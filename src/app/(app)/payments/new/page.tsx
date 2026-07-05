"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { api } from "@/lib/api";
import type { Invoice, Party } from "@/lib/types";
import { formatDate, money, toInputDate } from "@/lib/format";
import {
  Button,
  Card,
  ErrorNote,
  Field,
  Input,
  PageHeader,
  Select,
} from "@/components/ui";

interface ListResponse {
  invoices: Invoice[];
}

export default function NewPaymentPage() {
  const router = useRouter();
  const [direction, setDirection] = useState<"IN" | "OUT">("IN");
  const [partyId, setPartyId] = useState("");
  const [amountRupees, setAmountRupees] = useState("");
  const [mode, setMode] = useState("UPI");
  const [date, setDate] = useState(toInputDate(new Date()));
  const [reference, setReference] = useState("");
  const [allocs, setAllocs] = useState<Record<string, string>>({}); // invoiceId -> rupees

  const { data: parties } = useQuery({
    queryKey: ["parties", ""],
    queryFn: () => api<Party[]>("/parties"),
  });

  const invoiceType = direction === "IN" ? "SALE" : "PURCHASE";
  const { data: openInvoices } = useQuery({
    queryKey: ["open-invoices", partyId, invoiceType],
    queryFn: async () => {
      const [issued, partial] = await Promise.all([
        api<ListResponse>(`/invoices?type=${invoiceType}&partyId=${partyId}&status=ISSUED&pageSize=50`),
        api<ListResponse>(
          `/invoices?type=${invoiceType}&partyId=${partyId}&status=PARTIALLY_PAID&pageSize=50`
        ),
      ]);
      return [...partial.invoices, ...issued.invoices];
    },
    enabled: !!partyId,
  });

  const relevantParties = (parties ?? []).filter((p) =>
    direction === "IN" ? p.type !== "SUPPLIER" : p.type !== "CUSTOMER"
  );

  const amountPaise = Math.round(parseFloat(amountRupees || "0") * 100);
  const allocatedPaise = useMemo(
    () =>
      Object.values(allocs).reduce((s, v) => s + Math.round(parseFloat(v || "0") * 100), 0),
    [allocs]
  );

  const create = useMutation({
    mutationFn: () =>
      api("/payments", {
        method: "POST",
        body: {
          direction,
          partyId,
          amountPaise,
          mode,
          date,
          reference: reference || undefined,
          allocations: Object.entries(allocs)
            .map(([invoiceId, rupees]) => ({
              invoiceId,
              amountPaise: Math.round(parseFloat(rupees || "0") * 100),
            }))
            .filter((a) => a.amountPaise > 0),
        },
      }),
    onSuccess: () => router.replace("/payments"),
  });

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Record payment"
        subtitle="Allocate against open invoices, or leave on account"
      />

      <Card className="space-y-3 p-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Direction">
            <Select
              value={direction}
              onChange={(e) => {
                setDirection(e.target.value as "IN" | "OUT");
                setAllocs({});
              }}
            >
              <option value="IN">Received from customer</option>
              <option value="OUT">Paid to supplier</option>
            </Select>
          </Field>
          <Field label="Party">
            <Select
              value={partyId}
              onChange={(e) => {
                setPartyId(e.target.value);
                setAllocs({});
              }}
            >
              <option value="">Select…</option>
              {relevantParties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Amount (₹)">
            <Input
              type="number"
              min="0.01"
              step="0.01"
              value={amountRupees}
              onChange={(e) => setAmountRupees(e.target.value)}
              required
            />
          </Field>
          <Field label="Mode">
            <Select value={mode} onChange={(e) => setMode(e.target.value)}>
              {["UPI", "CASH", "BANK", "CHEQUE", "CARD"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </Select>
          </Field>
          <Field label="Date">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
        </div>
        <Field label="Reference (optional)">
          <Input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="UTR / cheque no."
          />
        </Field>

        {partyId && (openInvoices?.length ?? 0) > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">
              Allocate to open invoices
            </p>
            <div className="space-y-2">
              {openInvoices!.map((inv) => {
                const pending = inv.grandTotalPaise - inv.amountPaidPaise;
                return (
                  <div key={inv.id} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2">
                    <div className="flex-1">
                      <p className="text-sm font-medium text-slate-800">{inv.invoiceNumber}</p>
                      <p className="text-xs text-slate-400">
                        {formatDate(inv.invoiceDate)} · pending {money(pending)}
                      </p>
                    </div>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      max={pending / 100}
                      placeholder="0.00"
                      className="w-32"
                      value={allocs[inv.id] ?? ""}
                      onChange={(e) => setAllocs((a) => ({ ...a, [inv.id]: e.target.value }))}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() =>
                        setAllocs((a) => ({ ...a, [inv.id]: String(pending / 100) }))
                      }
                    >
                      Full
                    </Button>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Allocated {money(allocatedPaise)} of {money(amountPaise || 0)}
              {allocatedPaise > amountPaise && (
                <span className="ml-1 font-medium text-red-600">— exceeds the payment!</span>
              )}
            </p>
          </div>
        )}

        <ErrorNote error={create.error} />
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={() => router.back()}>
            Cancel
          </Button>
          <Button
            disabled={create.isPending || !partyId || amountPaise <= 0 || allocatedPaise > amountPaise}
            onClick={() => create.mutate()}
          >
            {create.isPending ? "Saving…" : "Record payment"}
          </Button>
        </div>
      </Card>
    </div>
  );
}
