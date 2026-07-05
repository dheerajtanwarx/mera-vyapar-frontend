"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { ImagePlus, Trash2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useRef, useState } from "react";
import { api, apiUpload } from "@/lib/api";
import type { GstPreview, Invoice, Item, Party } from "@/lib/types";
import { money, toInputDate } from "@/lib/format";
import {
  Button,
  Card,
  ErrorNote,
  Field,
  Input,
  PageHeader,
  Select,
} from "@/components/ui";

interface Line {
  key: number;
  itemId: string;
  quantity: string;
  rateRupees: string;
  discountPercent: string;
}

let lineKey = 0;
const newLine = (): Line => ({
  key: ++lineKey,
  itemId: "",
  quantity: "1",
  rateRupees: "",
  discountPercent: "0",
});

interface Photo {
  key: number;
  previewUrl: string; // local object URL for instant preview
  status: "uploading" | "done" | "error";
  url?: string;
  publicId?: string;
  error?: string;
}

const MAX_PHOTOS = 10;

function InvoiceCreate() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const type = searchParams.get("type") === "PURCHASE" ? "PURCHASE" : "SALE";
  const isSale = type === "SALE";

  const { data: parties } = useQuery({
    queryKey: ["parties", ""],
    queryFn: () => api<Party[]>("/parties"),
  });
  const { data: items } = useQuery({
    queryKey: ["items", ""],
    queryFn: () => api<Item[]>("/items"),
  });
  const { data: states } = useQuery({
    queryKey: ["states"],
    queryFn: () => api<Record<string, string>>("/states"),
  });

  const [partyId, setPartyId] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(toInputDate(new Date()));
  const [placeOfSupply, setPlaceOfSupply] = useState("");
  const [supplierBillNumber, setSupplierBillNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function addPhotos(files: FileList | null) {
    if (!files) return;
    const room = MAX_PHOTOS - photos.length;
    for (const file of Array.from(files).slice(0, room)) {
      const key = ++lineKey;
      setPhotos((ps) => [
        ...ps,
        { key, previewUrl: URL.createObjectURL(file), status: "uploading" },
      ]);
      apiUpload<{ url: string; publicId: string }>("/uploads", file)
        .then(({ url, publicId }) =>
          setPhotos((ps) =>
            ps.map((p) => (p.key === key ? { ...p, status: "done", url, publicId } : p))
          )
        )
        .catch((err: Error) =>
          setPhotos((ps) =>
            ps.map((p) => (p.key === key ? { ...p, status: "error", error: err.message } : p))
          )
        );
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function removePhoto(key: number) {
    setPhotos((ps) => {
      const photo = ps.find((p) => p.key === key);
      if (photo) URL.revokeObjectURL(photo.previewUrl);
      return ps.filter((p) => p.key !== key);
    });
  }

  const uploading = photos.some((p) => p.status === "uploading");

  const itemMap = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);
  const relevantParties = (parties ?? []).filter((p) =>
    isSale ? p.type !== "SUPPLIER" : p.type !== "CUSTOMER"
  );
  const party = relevantParties.find((p) => p.id === partyId);
  const effectivePos = placeOfSupply || party?.stateCode || "";

  function setLine(key: number, patch: Partial<Line>) {
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function pickItem(key: number, itemId: string) {
    const item = itemMap.get(itemId);
    setLine(key, {
      itemId,
      rateRupees: item
        ? String((isSale ? item.salePricePaise : item.purchasePricePaise) / 100)
        : "",
    });
  }

  const validLines = lines.filter(
    (l) => l.itemId && parseFloat(l.quantity) > 0 && parseFloat(l.rateRupees) >= 0
  );

  const previewBody = useMemo(() => {
    if (!effectivePos || validLines.length === 0) return null;
    return {
      placeOfSupplyStateCode: effectivePos,
      lines: validLines.map((l) => ({
        itemId: l.itemId,
        quantity: parseFloat(l.quantity),
        ratePaise: Math.round(parseFloat(l.rateRupees) * 100),
        discountPercent: parseFloat(l.discountPercent || "0"),
        taxRatePercent: Number(itemMap.get(l.itemId)?.taxRatePercent ?? 0),
      })),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(validLines), effectivePos, itemMap]);

  const { data: preview } = useQuery({
    queryKey: ["preview", previewBody],
    queryFn: () => api<GstPreview>("/invoices/preview", { method: "POST", body: previewBody }),
    enabled: !!previewBody,
    placeholderData: (prev) => prev,
  });

  const create = useMutation({
    mutationFn: () =>
      api<{ invoice: Invoice; warnings: string[] }>("/invoices", {
        method: "POST",
        body: {
          type,
          partyId,
          invoiceDate,
          placeOfSupplyStateCode: effectivePos || undefined,
          supplierBillNumber: isSale ? undefined : supplierBillNumber,
          notes: notes || undefined,
          images: isSale
            ? undefined
            : photos
                .filter((p) => p.status === "done")
                .map((p) => ({ url: p.url!, publicId: p.publicId! })),
          lines: validLines.map((l) => ({
            itemId: l.itemId,
            quantity: parseFloat(l.quantity),
            ratePaise: Math.round(parseFloat(l.rateRupees) * 100),
            discountPercent: parseFloat(l.discountPercent || "0"),
          })),
        },
      }),
    onSuccess: ({ invoice, warnings }) => {
      if (warnings?.length) alert(`Saved with warnings:\n\n${warnings.join("\n")}`);
      router.replace(`/invoices/${invoice.id}`);
    },
  });

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title={isSale ? "New sale invoice" : "Record purchase"}
        subtitle={
          isSale
            ? "The invoice number is allocated when you save — sequential, no gaps"
            : "Enter the bill exactly as your supplier issued it"
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card className="space-y-3 p-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label={isSale ? "Customer" : "Supplier"}>
                <Select value={partyId} onChange={(e) => setPartyId(e.target.value)} required>
                  <option value="">Select…</option>
                  {relevantParties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Date">
                <Input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  required
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field
                label="Place of supply"
                hint="Decides CGST+SGST vs IGST — not the billing address"
              >
                <Select value={effectivePos} onChange={(e) => setPlaceOfSupply(e.target.value)}>
                  <option value="">Select…</option>
                  {states &&
                    Object.entries(states).map(([code, name]) => (
                      <option key={code} value={code}>
                        {name}
                      </option>
                    ))}
                </Select>
              </Field>
              {!isSale && (
                <Field label="Supplier bill no.">
                  <Input
                    value={supplierBillNumber}
                    onChange={(e) => setSupplierBillNumber(e.target.value)}
                    required
                  />
                </Field>
              )}
            </div>
          </Card>

          <Card className="p-4">
            <div className="mb-2 grid grid-cols-[1fr_80px_110px_80px_100px_32px] gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>Item</span>
              <span>Qty</span>
              <span>Rate (₹)</span>
              <span>Disc %</span>
              <span className="text-right">Amount</span>
              <span />
            </div>
            <div className="space-y-2">
              {lines.map((line, idx) => {
                const item = itemMap.get(line.itemId);
                const amount =
                  item && parseFloat(line.quantity) > 0 && line.rateRupees
                    ? Math.round(
                        parseFloat(line.quantity) *
                          parseFloat(line.rateRupees) *
                          100 *
                          (1 - parseFloat(line.discountPercent || "0") / 100)
                      )
                    : null;
                return (
                  <div
                    key={line.key}
                    className="grid grid-cols-[1fr_80px_110px_80px_100px_32px] items-center gap-2"
                  >
                    <Select value={line.itemId} onChange={(e) => pickItem(line.key, e.target.value)}>
                      <option value="">Select item…</option>
                      {(items ?? []).map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name}
                          {i.designNumber ? ` [${i.designNumber}]` : ""} · {Number(i.taxRatePercent)}%
                        </option>
                      ))}
                    </Select>
                    <Input
                      type="number"
                      min="0.001"
                      step="0.001"
                      value={line.quantity}
                      onChange={(e) => setLine(line.key, { quantity: e.target.value })}
                    />
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={line.rateRupees}
                      onChange={(e) => setLine(line.key, { rateRupees: e.target.value })}
                    />
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      value={line.discountPercent}
                      onChange={(e) => setLine(line.key, { discountPercent: e.target.value })}
                    />
                    <span className="text-right text-sm tabular-nums text-slate-700">
                      {amount !== null ? money(amount) : "—"}
                      {item && (
                        <span className="block text-[10px] text-slate-400">
                          {item.unit} · GST {Number(item.taxRatePercent)}%
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setLines((ls) => (ls.length > 1 ? ls.filter((l) => l.key !== line.key) : ls))
                      }
                      className="rounded p-1 text-slate-300 hover:bg-red-50 hover:text-red-500"
                      tabIndex={-1}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                );
              })}
            </div>
            <Button
              type="button"
              variant="ghost"
              className="mt-3"
              onClick={() => setLines((ls) => [...ls, newLine()])}
            >
              + Add line
            </Button>
          </Card>

          {!isSale && (
            <Card className="p-4">
              <div className="mb-1 flex items-baseline justify-between">
                <h2 className="text-sm font-semibold text-slate-800">Product photos (optional)</h2>
                <span className="text-xs text-slate-400">
                  {photos.length}/{MAX_PHOTOS} · max 5 MB each
                </span>
              </div>
              <p className="mb-3 text-xs text-slate-500">
                Attach photos of the goods received — handy for matching designs later
              </p>
              <div className="flex flex-wrap gap-3">
                {photos.map((photo) => (
                  <div
                    key={photo.key}
                    className="group relative h-24 w-24 overflow-hidden rounded-lg border border-slate-200"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.previewUrl}
                      alt="Product photo"
                      className={`h-full w-full object-cover ${
                        photo.status === "uploading" ? "opacity-40" : ""
                      }`}
                    />
                    {photo.status === "uploading" && (
                      <span className="absolute inset-0 flex items-center justify-center text-[10px] font-medium text-slate-600">
                        Uploading…
                      </span>
                    )}
                    {photo.status === "error" && (
                      <span
                        title={photo.error}
                        className="absolute inset-x-0 bottom-0 bg-red-600/90 px-1 py-0.5 text-center text-[10px] text-white"
                      >
                        Failed
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => removePhoto(photo.key)}
                      className="absolute right-1 top-1 hidden rounded bg-white/90 p-1 text-red-500 shadow group-hover:block"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
                {photos.length < MAX_PHOTOS && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 text-slate-400 hover:border-brand-400 hover:text-brand-600"
                  >
                    <ImagePlus size={20} />
                    <span className="text-[11px] font-medium">Add photo</span>
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic"
                multiple
                className="hidden"
                onChange={(e) => addPhotos(e.target.files)}
              />
            </Card>
          )}

          <Card className="p-4">
            <Field label="Notes (optional)">
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Transport, LR number, terms…"
              />
            </Field>
          </Card>
        </div>

        <div>
          <Card className="sticky top-6 p-4">
            <h2 className="mb-3 text-sm font-semibold text-slate-800">Tax summary</h2>
            {preview && previewBody ? (
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Taxable value</dt>
                  <dd className="tabular-nums">{money(preview.subtotalPaise)}</dd>
                </div>
                {preview.supplyType === "INTRA" ? (
                  <>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">CGST</dt>
                      <dd className="tabular-nums">{money(preview.totalCgstPaise)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">SGST</dt>
                      <dd className="tabular-nums">{money(preview.totalSgstPaise)}</dd>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between">
                    <dt className="text-slate-500">IGST</dt>
                    <dd className="tabular-nums">{money(preview.totalIgstPaise)}</dd>
                  </div>
                )}
                <div className="flex justify-between">
                  <dt className="text-slate-500">Round off</dt>
                  <dd className="tabular-nums">
                    {preview.roundOffPaise >= 0 ? "+" : "−"}
                    {money(Math.abs(preview.roundOffPaise))}
                  </dd>
                </div>
                <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-base font-semibold">
                  <dt>Total</dt>
                  <dd className="tabular-nums">{money(preview.grandTotalPaise)}</dd>
                </div>
                <p className="pt-1 text-xs text-slate-400">
                  {preview.supplyType === "INTRA" ? "Within-state supply" : "Inter-state supply"} ·
                  tax rounded per line
                </p>
              </dl>
            ) : (
              <p className="text-sm text-slate-400">Add items to see the live GST breakup</p>
            )}

            <ErrorNote error={create.error} />
            <Button
              className="mt-4 w-full"
              disabled={
                create.isPending ||
                uploading ||
                !partyId ||
                validLines.length === 0 ||
                (!isSale && !supplierBillNumber)
              }
              onClick={() => create.mutate()}
            >
              {create.isPending
                ? "Saving…"
                : uploading
                  ? "Uploading photos…"
                  : isSale
                    ? "Save & issue invoice"
                    : "Save purchase"}
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function InvoiceCreatePage() {
  return (
    <Suspense>
      <InvoiceCreate />
    </Suspense>
  );
}
