"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Pencil, Plus, Printer, ScanBarcode, Search, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { api, apiUpload } from "@/lib/api";
import type { Item } from "@/lib/types";
import { money } from "@/lib/format";
import {
  Button,
  Card,
  EmptyState,
  ErrorNote,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Td,
  Th,
} from "@/components/ui";
import { useSession } from "@/components/shell";

const UNITS = ["PCS", "MTR", "THAN", "BALE", "KG", "SET", "BOX", "DOZEN"];
const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28];

interface ItemPhoto {
  previewUrl: string;
  status: "uploading" | "done" | "error";
  url?: string;
  publicId?: string;
  error?: string;
}

function ItemForm({ initial, onClose }: { initial?: Item; onClose: () => void }) {
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<ItemPhoto | null>(
    initial?.imageUrl
      ? {
          previewUrl: initial.imageUrl,
          status: "done",
          url: initial.imageUrl,
          publicId: initial.imagePublicId ?? undefined,
        }
      : null
  );
  const [form, setForm] = useState({
    name: initial?.name ?? "",
    designNumber: initial?.designNumber ?? "",
    barcode: initial?.barcode ?? "",
    type: initial?.type ?? ("GOODS" as Item["type"]),
    hsnOrSac: initial?.hsnOrSac ?? "",
    unit: initial?.unit ?? "PCS",
    salePriceRupees: initial ? String(initial.salePricePaise / 100) : "",
    purchasePriceRupees: initial ? String(initial.purchasePricePaise / 100) : "",
    taxRatePercent: initial ? Number(initial.taxRatePercent) : 5,
    lowStockThreshold: initial ? Number(initial.lowStockThreshold) : 0,
    openingStockQty: 0,
  });

  function pickPhoto(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setPhoto({ previewUrl: URL.createObjectURL(file), status: "uploading" });
    apiUpload<{ url: string; publicId: string }>("/uploads", file)
      .then(({ url, publicId }) =>
        setPhoto((p) => (p ? { ...p, status: "done", url, publicId } : p))
      )
      .catch((err: Error) =>
        setPhoto((p) => (p ? { ...p, status: "error", error: err.message } : p))
      );
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  const mutation = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name,
        designNumber: form.designNumber || undefined,
        barcode: form.barcode.trim() || (initial ? null : undefined),
        imageUrl: photo?.status === "done" ? photo.url : initial ? null : undefined,
        imagePublicId: photo?.status === "done" ? photo.publicId : initial ? null : undefined,
        type: form.type,
        hsnOrSac: form.hsnOrSac,
        unit: form.unit,
        salePricePaise: Math.round(parseFloat(form.salePriceRupees || "0") * 100),
        purchasePricePaise: Math.round(parseFloat(form.purchasePriceRupees || "0") * 100),
        taxRatePercent: form.taxRatePercent,
        lowStockThreshold: form.lowStockThreshold,
        ...(initial ? {} : { openingStockQty: form.openingStockQty }),
      };
      return initial
        ? api(`/items/${initial.id}`, { method: "PATCH", body })
        : api("/items", { method: "POST", body });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["items"] });
      onClose();
    },
  });

  return (
    <Modal title={initial ? `Edit ${initial.name}` : "Add item"} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="space-y-3"
      >
        <div className="flex items-center gap-3">
          {photo ? (
            <div className="group relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photo.previewUrl}
                alt="Item photo"
                className={`h-full w-full object-cover ${photo.status === "uploading" ? "opacity-40" : ""}`}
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
                onClick={() => setPhoto(null)}
                className="absolute right-1 top-1 hidden rounded bg-white/90 p-1 text-red-500 shadow group-hover:block"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex h-20 w-20 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-slate-300 text-slate-400 hover:border-brand-400 hover:text-brand-600"
            >
              <Camera size={18} />
              <span className="text-[10px] font-medium">Add photo</span>
            </button>
          )}
          <p className="text-xs text-slate-400">
            Click a photo of the item — on a phone this opens the camera. Shown on the POS screen
            so billers pick the right design.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic"
            capture="environment"
            className="hidden"
            onChange={(e) => pickPhoto(e.target.files)}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name" className="col-span-2 sm:col-span-1">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus />
          </Field>
          <Field label="Design no. (optional)">
            <Input
              value={form.designNumber}
              onChange={(e) => setForm({ ...form, designNumber: e.target.value })}
              placeholder="D-1024"
            />
          </Field>
        </div>
        <Field
          label="Barcode (optional)"
          hint="Leave blank to auto-generate an EAN-13 on the first purchase — or scan/type the supplier's code"
        >
          <Input
            value={form.barcode}
            onChange={(e) => setForm({ ...form, barcode: e.target.value })}
            placeholder="Scan or type…"
          />
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Type">
            <Select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value as Item["type"] })}
            >
              <option value="GOODS">Goods</option>
              <option value="SERVICE">Service</option>
            </Select>
          </Field>
          <Field label="HSN / SAC">
            <Input
              value={form.hsnOrSac}
              onChange={(e) => setForm({ ...form, hsnOrSac: e.target.value.replace(/\D/g, "") })}
              placeholder="5208"
              maxLength={8}
            />
          </Field>
          <Field label="Unit">
            <Select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
              {UNITS.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Sale price (₹)">
            <Input
              type="number"
              min={0}
              step="0.01"
              value={form.salePriceRupees}
              onChange={(e) => setForm({ ...form, salePriceRupees: e.target.value })}
              required
            />
          </Field>
          <Field label="Purchase price (₹)">
            <Input
              type="number"
              min={0}
              step="0.01"
              value={form.purchasePriceRupees}
              onChange={(e) => setForm({ ...form, purchasePriceRupees: e.target.value })}
            />
          </Field>
          <Field label="GST rate">
            <Select
              value={form.taxRatePercent}
              onChange={(e) => setForm({ ...form, taxRatePercent: parseFloat(e.target.value) })}
            >
              {GST_RATES.map((r) => (
                <option key={r} value={r}>
                  {r}%
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {form.type === "GOODS" && (
          <div className="grid grid-cols-2 gap-3">
            {!initial && (
              <Field label="Opening stock">
                <Input
                  type="number"
                  min={0}
                  step="0.001"
                  value={form.openingStockQty}
                  onChange={(e) =>
                    setForm({ ...form, openingStockQty: parseFloat(e.target.value || "0") })
                  }
                />
              </Field>
            )}
            <Field label="Low-stock alert below">
              <Input
                type="number"
                min={0}
                step="0.001"
                value={form.lowStockThreshold}
                onChange={(e) =>
                  setForm({ ...form, lowStockThreshold: parseFloat(e.target.value || "0") })
                }
              />
            </Field>
          </div>
        )}
        <ErrorNote error={mutation.error} />
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending || photo?.status === "uploading"}>
            {mutation.isPending
              ? "Saving…"
              : photo?.status === "uploading"
                ? "Uploading photo…"
                : initial
                  ? "Save changes"
                  : "Add item"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function ItemsPage() {
  const { canWrite } = useSession();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<null | { item?: Item }>(null);

  const { data: items, isLoading } = useQuery({
    queryKey: ["items", search],
    queryFn: () => api<Item[]>(`/items${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  });

  const generateBarcode = useMutation({
    mutationFn: (itemId: string) =>
      api<Item>(`/items/${itemId}/generate-barcode`, { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["items"] }),
  });

  return (
    <div>
      <PageHeader
        title="Items"
        subtitle="Stock is calculated from movements — every change is traceable"
        actions={
          canWrite && (
            <Button onClick={() => setModal({})}>
              <Plus size={16} /> Add item
            </Button>
          )
        }
      />

      <div className="relative mb-4 max-w-sm">
        <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
        <Input
          className="pl-9"
          placeholder="Search name, design no., HSN…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <Card>
        {isLoading ? (
          <EmptyState title="Loading…" />
        ) : !items?.length ? (
          <EmptyState title="No items yet" hint="Add fabrics, garments, or services you sell" />
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <Th>Item</Th>
                <Th>HSN</Th>
                <Th>GST</Th>
                <Th right>Sale price</Th>
                <Th right>Stock</Th>
                {canWrite && <Th />}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const low =
                  item.type === "GOODS" && (item.stockQty ?? 0) <= Number(item.lowStockThreshold);
                return (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <Td>
                      <span className="flex items-center gap-2.5">
                        {item.imageUrl ? (
                          <a href={item.imageUrl} target="_blank" rel="noreferrer" className="shrink-0">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="h-9 w-9 rounded-md border border-slate-200 object-cover"
                            />
                          </a>
                        ) : (
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-300">
                            <Camera size={14} />
                          </span>
                        )}
                        <span>
                          <span className="font-medium text-slate-800">{item.name}</span>
                          {item.designNumber && (
                            <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">
                              {item.designNumber}
                            </span>
                          )}
                          {item.barcode && (
                            <span className="block font-mono text-[11px] text-slate-400">
                              {item.barcode}
                            </span>
                          )}
                        </span>
                      </span>
                    </Td>
                    <Td>{item.hsnOrSac || <span className="text-amber-600 text-xs">missing</span>}</Td>
                    <Td>{Number(item.taxRatePercent)}%</Td>
                    <Td right>
                      {money(item.salePricePaise)}
                      <span className="text-xs text-slate-400">/{item.unit}</span>
                    </Td>
                    <Td right>
                      {item.type === "SERVICE" ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <span className={low ? "font-semibold text-red-600" : ""}>
                          {item.stockQty} {item.unit}
                        </span>
                      )}
                    </Td>
                    {canWrite && (
                      <Td right>
                        {item.type === "GOODS" &&
                          (item.barcode ? (
                            <a
                              href={`/print/labels?item=${item.id}&copies=${Math.max(1, Math.round(item.stockQty ?? 1))}`}
                              target="_blank"
                              title="Print barcode labels"
                              className="inline-block rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            >
                              <Printer size={14} />
                            </a>
                          ) : (
                            <button
                              onClick={() => generateBarcode.mutate(item.id)}
                              disabled={generateBarcode.isPending}
                              title="Generate barcode"
                              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            >
                              <ScanBarcode size={14} />
                            </button>
                          ))}
                        <button
                          onClick={() => setModal({ item })}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        >
                          <Pencil size={14} />
                        </button>
                      </Td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      {modal && <ItemForm initial={modal.item} onClose={() => setModal(null)} />}
    </div>
  );
}
