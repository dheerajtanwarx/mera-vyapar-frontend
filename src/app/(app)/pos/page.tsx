"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Minus, Plus, Printer, ScanBarcode, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";
import type { GstPreview, Invoice, Item, Party } from "@/lib/types";
import { money, toInputDate } from "@/lib/format";
import { Button, Card, ErrorNote, Field, Input, PageHeader, Select } from "@/components/ui";
import { useSession } from "@/components/shell";

const WALK_IN_NAME = "Walk-in Customer";
const PAY_MODES = ["CASH", "UPI", "CARD"] as const;

interface CartLine {
  item: Item;
  quantity: number;
  rateRupees: string;
}

interface SaleDone {
  invoice: Invoice;
  changePaise: number;
}

/**
 * Counter billing: scan a barcode (USB scanners type the code + Enter) or
 * search by name to build the cart, take payment, done. Uses the same
 * invoice + payment APIs as everything else, so numbering, GST, stock and
 * the audit trail all behave exactly like a normal sale.
 */
export default function PosPage() {
  const { me, companyId, canWrite } = useSession();
  const qc = useQueryClient();
  const companyState =
    me.memberships.find((m) => m.company.id === companyId)?.company.stateCode ?? "";

  const { data: parties } = useQuery({
    queryKey: ["parties", ""],
    queryFn: () => api<Party[]>("/parties"),
  });
  const { data: items } = useQuery({
    queryKey: ["items", ""],
    queryFn: () => api<Item[]>("/items"),
  });

  const [scan, setScan] = useState("");
  const [scanError, setScanError] = useState<string | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [partyId, setPartyId] = useState("walkin");
  const [mode, setMode] = useState<(typeof PAY_MODES)[number]>("CASH");
  const [receivedRupees, setReceivedRupees] = useState("");
  const [done, setDone] = useState<SaleDone | null>(null);
  const scanRef = useRef<HTMLInputElement>(null);

  // Keep the scan box focused so the hardware scanner always lands here
  useEffect(() => {
    if (!done) scanRef.current?.focus();
  }, [done, cart.length]);

  const customers = (parties ?? []).filter((p) => p.type !== "SUPPLIER");
  const selectedParty = customers.find((p) => p.id === partyId);
  const placeOfSupply = selectedParty?.stateCode || companyState;

  function addItem(item: Item) {
    if (item.type === "GOODS" && (item.stockQty ?? 0) <= 0) {
      setScanError(`"${item.name}" is out of stock`);
      return;
    }
    setScanError(null);
    setCart((c) => {
      const existing = c.find((l) => l.item.id === item.id);
      if (existing)
        return c.map((l) =>
          l.item.id === item.id ? { ...l, quantity: l.quantity + 1 } : l
        );
      return [...c, { item, quantity: 1, rateRupees: String(item.salePricePaise / 100) }];
    });
  }

  async function handleScan() {
    const code = scan.trim();
    setScan("");
    if (!code) return;
    // Exact barcode first; fall back to the already-loaded item list by name
    try {
      const item = await api<Item>(`/items/by-barcode/${encodeURIComponent(code)}`);
      addItem(item);
      return;
    } catch {
      /* not a barcode — try name/design match below */
    }
    const q = code.toLowerCase();
    const matches = (items ?? []).filter(
      (i) =>
        i.isActive &&
        (i.name.toLowerCase().includes(q) || i.designNumber?.toLowerCase().includes(q))
    );
    if (matches.length === 1) addItem(matches[0]);
    else if (matches.length === 0) setScanError(`Nothing matches "${code}"`);
    else setScanError(`"${code}" matches ${matches.length} items — pick from the list below`);
  }

  const searchMatches = useMemo(() => {
    const q = scan.trim().toLowerCase();
    const list = (items ?? []).filter((i) => i.isActive);
    if (!q) return list.slice(0, 12);
    return list
      .filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.designNumber?.toLowerCase().includes(q) ||
          i.barcode?.includes(q)
      )
      .slice(0, 12);
  }, [items, scan]);

  function setLine(itemId: string, patch: Partial<Pick<CartLine, "quantity" | "rateRupees">>) {
    setCart((c) => c.map((l) => (l.item.id === itemId ? { ...l, ...patch } : l)));
  }

  const validLines = cart.filter((l) => l.quantity > 0 && parseFloat(l.rateRupees) >= 0);

  const previewBody = useMemo(() => {
    if (!placeOfSupply || validLines.length === 0) return null;
    return {
      placeOfSupplyStateCode: placeOfSupply,
      lines: validLines.map((l) => ({
        itemId: l.item.id,
        quantity: l.quantity,
        ratePaise: Math.round(parseFloat(l.rateRupees) * 100),
        discountPercent: 0,
        taxRatePercent: Number(l.item.taxRatePercent),
      })),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(validLines.map((l) => [l.item.id, l.quantity, l.rateRupees])), placeOfSupply]);

  const { data: preview } = useQuery({
    queryKey: ["pos-preview", previewBody],
    queryFn: () => api<GstPreview>("/invoices/preview", { method: "POST", body: previewBody }),
    enabled: !!previewBody,
    placeholderData: (prev) => prev,
  });

  const totalPaise = preview?.grandTotalPaise ?? 0;
  const receivedPaise = Math.round(parseFloat(receivedRupees || "0") * 100);

  const checkout = useMutation({
    mutationFn: async (): Promise<SaleDone> => {
      // Walk-in sales need a party too — create the standing one on first use
      let buyerId = partyId;
      if (buyerId === "walkin") {
        const existing = customers.find((p) => p.name === WALK_IN_NAME);
        buyerId = existing
          ? existing.id
          : (
              await api<Party>("/parties", {
                method: "POST",
                body: { name: WALK_IN_NAME, type: "CUSTOMER", stateCode: companyState },
              })
            ).id;
      }

      const { invoice } = await api<{ invoice: Invoice; warnings: string[] }>("/invoices", {
        method: "POST",
        body: {
          type: "SALE",
          partyId: buyerId,
          invoiceDate: toInputDate(new Date()),
          placeOfSupplyStateCode: placeOfSupply,
          lines: validLines.map((l) => ({
            itemId: l.item.id,
            quantity: l.quantity,
            ratePaise: Math.round(parseFloat(l.rateRupees) * 100),
            discountPercent: 0,
          })),
        },
      });

      // Record what lands in the drawer; extra cash handed over is change, not revenue
      const paidPaise = Math.min(receivedPaise, invoice.grandTotalPaise);
      if (paidPaise > 0) {
        await api("/payments", {
          method: "POST",
          body: {
            direction: "IN",
            partyId: buyerId,
            amountPaise: paidPaise,
            mode,
            date: toInputDate(new Date()),
            notes: "POS sale",
            allocations: [{ invoiceId: invoice.id, amountPaise: paidPaise }],
          },
        });
      }
      return { invoice, changePaise: Math.max(0, receivedPaise - invoice.grandTotalPaise) };
    },
    onSuccess: (result) => {
      qc.invalidateQueries({ queryKey: ["items"] });
      qc.invalidateQueries({ queryKey: ["invoices"] });
      qc.invalidateQueries({ queryKey: ["parties"] });
      setDone(result);
    },
  });

  function resetSale() {
    setCart([]);
    setScan("");
    setScanError(null);
    setReceivedRupees("");
    setDone(null);
    checkout.reset();
  }

  if (!canWrite)
    return (
      <PageHeader title="POS billing" subtitle="You need biller access to use the counter" />
    );

  if (done)
    return (
      <div className="mx-auto max-w-md pt-16 text-center">
        <CheckCircle2 className="mx-auto text-emerald-500" size={56} />
        <h1 className="mt-4 text-xl font-semibold text-slate-900">
          {done.invoice.invoiceNumber} saved
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Total {money(done.invoice.grandTotalPaise)}
          {done.changePaise > 0 && (
            <>
              {" "}· change to return{" "}
              <span className="font-semibold text-slate-900">{money(done.changePaise)}</span>
            </>
          )}
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <a href={`/print/invoice/${done.invoice.id}`} target="_blank">
            <Button variant="secondary">
              <Printer size={15} /> Print receipt
            </Button>
          </a>
          <Button onClick={resetSale} autoFocus>
            New sale
          </Button>
        </div>
      </div>
    );

  return (
    <div>
      <PageHeader
        title="POS billing"
        subtitle="Scan a barcode or search an item — Enter adds it to the cart"
      />

      <div className="grid gap-4 lg:grid-cols-5">
        {/* Left: scan + pick */}
        <div className="space-y-4 lg:col-span-3">
          <Card className="p-4">
            <div className="relative">
              <ScanBarcode size={18} className="absolute left-3 top-2.5 text-slate-400" />
              <Input
                ref={scanRef}
                className="pl-10 text-base"
                placeholder="Scan barcode or type item name…"
                value={scan}
                onChange={(e) => {
                  setScan(e.target.value);
                  setScanError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleScan();
                  }
                }}
              />
            </div>
            {scanError && <p className="mt-2 text-sm text-amber-600">{scanError}</p>}
          </Card>

          <Card className="p-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {searchMatches.map((item) => {
                const out = item.type === "GOODS" && (item.stockQty ?? 0) <= 0;
                return (
                  <button
                    key={item.id}
                    onClick={() => addItem(item)}
                    disabled={out}
                    className="rounded-lg border border-slate-200 p-2.5 text-left hover:border-brand-500 hover:bg-brand-50 disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:bg-white"
                  >
                    {item.imageUrl && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="mb-1.5 h-16 w-full rounded-md object-cover"
                      />
                    )}
                    <p className="truncate text-sm font-medium text-slate-800">{item.name}</p>
                    <p className="truncate text-[11px] text-slate-400">
                      {item.designNumber ? `${item.designNumber} · ` : ""}
                      {out ? "Out of stock" : `${item.stockQty ?? 0} ${item.unit}`}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">
                      {money(item.salePricePaise)}
                    </p>
                  </button>
                );
              })}
              {searchMatches.length === 0 && (
                <p className="col-span-full py-8 text-center text-sm text-slate-400">
                  No matching items
                </p>
              )}
            </div>
          </Card>
        </div>

        {/* Right: cart + payment */}
        <div className="lg:col-span-2">
          <Card className="sticky top-6 p-4">
            <h2 className="mb-3 text-sm font-semibold text-slate-800">
              Cart {cart.length > 0 && `(${cart.length})`}
            </h2>

            {cart.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">Scan something to start</p>
            ) : (
              <div className="mb-3 max-h-72 space-y-2 overflow-y-auto pr-1">
                {cart.map((line) => (
                  <div key={line.item.id} className="rounded-lg border border-slate-100 p-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-medium text-slate-800">
                        {line.item.name}
                      </p>
                      <button
                        onClick={() => setCart((c) => c.filter((l) => l.item.id !== line.item.id))}
                        className="rounded p-0.5 text-slate-300 hover:text-red-500"
                        tabIndex={-1}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <button
                        onClick={() =>
                          setLine(line.item.id, { quantity: Math.max(1, line.quantity - 1) })
                        }
                        className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-50"
                      >
                        <Minus size={12} />
                      </button>
                      <span className="w-8 text-center text-sm tabular-nums">{line.quantity}</span>
                      <button
                        onClick={() => setLine(line.item.id, { quantity: line.quantity + 1 })}
                        className="rounded border border-slate-200 p-1 text-slate-500 hover:bg-slate-50"
                      >
                        <Plus size={12} />
                      </button>
                      <span className="text-xs text-slate-400">×</span>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.rateRupees}
                        onChange={(e) => setLine(line.item.id, { rateRupees: e.target.value })}
                        className="h-7 w-24 px-2 py-0 text-right text-sm"
                      />
                      <span className="ml-auto text-sm font-medium tabular-nums text-slate-800">
                        {money(Math.round(line.quantity * parseFloat(line.rateRupees || "0") * 100))}
                      </span>
                    </div>
                    {line.item.type === "GOODS" && line.quantity > (line.item.stockQty ?? 0) && (
                      <p className="mt-1 text-[11px] text-amber-600">
                        Only {line.item.stockQty} {line.item.unit} in stock
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <Field label="Customer">
              <Select value={partyId} onChange={(e) => setPartyId(e.target.value)}>
                <option value="walkin">{WALK_IN_NAME}</option>
                {customers
                  .filter((p) => p.name !== WALK_IN_NAME)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </Select>
            </Field>

            {preview && validLines.length > 0 && (
              <dl className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm">
                <div className="flex justify-between text-slate-500">
                  <dt>Taxable</dt>
                  <dd className="tabular-nums">{money(preview.subtotalPaise)}</dd>
                </div>
                <div className="flex justify-between text-slate-500">
                  <dt>GST</dt>
                  <dd className="tabular-nums">
                    {money(
                      preview.totalCgstPaise + preview.totalSgstPaise + preview.totalIgstPaise
                    )}
                  </dd>
                </div>
                <div className="flex justify-between text-base font-semibold text-slate-900">
                  <dt>Total</dt>
                  <dd className="tabular-nums">{money(totalPaise)}</dd>
                </div>
              </dl>
            )}

            <div className="mt-3 grid grid-cols-2 gap-2">
              <Field label="Payment">
                <Select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as (typeof PAY_MODES)[number])}
                >
                  {PAY_MODES.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Received (₹)">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={receivedRupees}
                  onChange={(e) => setReceivedRupees(e.target.value)}
                  placeholder={totalPaise ? String(totalPaise / 100) : "0"}
                />
              </Field>
            </div>
            {receivedPaise > totalPaise && totalPaise > 0 && (
              <p className="mt-1 text-xs text-slate-500">
                Change to return:{" "}
                <span className="font-semibold text-slate-800">
                  {money(receivedPaise - totalPaise)}
                </span>
              </p>
            )}
            {receivedPaise > 0 && receivedPaise < totalPaise && (
              <p className="mt-1 text-xs text-amber-600">
                {money(totalPaise - receivedPaise)} stays pending on the customer&apos;s ledger
              </p>
            )}

            <ErrorNote error={checkout.error} />
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setReceivedRupees(String(totalPaise / 100));
                }}
                disabled={!totalPaise}
              >
                Exact {totalPaise ? money(totalPaise) : ""}
              </Button>
              <Button
                onClick={() => checkout.mutate()}
                disabled={checkout.isPending || validLines.length === 0 || !preview}
              >
                {checkout.isPending ? "Saving…" : "Complete sale"}
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
