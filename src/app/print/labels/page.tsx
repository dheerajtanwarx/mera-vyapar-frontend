"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Invoice, Item } from "@/lib/types";
import { money } from "@/lib/format";
import { BarcodeSvg } from "@/components/barcode";

interface LabelRow {
  itemId: string;
  name: string;
  designNumber: string | null;
  barcode: string | null;
  salePricePaise: number;
  copies: number;
}

/**
 * Barcode label sheet: one sticker per unit received. Reached from a purchase
 * (?invoice=<id>, copies default to the quantity bought) or from a single item
 * (?item=<id>&copies=N). Print on A4 sticker sheets or cut labels.
 */
function LabelSheet() {
  const params = useSearchParams();
  const invoiceId = params.get("invoice");
  const itemId = params.get("item");
  const defaultCopies = Math.max(1, parseInt(params.get("copies") ?? "1", 10) || 1);

  const { data: invoice } = useQuery({
    queryKey: ["invoice", invoiceId],
    queryFn: () => api<Invoice>(`/invoices/${invoiceId}`),
    enabled: !!invoiceId,
  });
  const { data: items } = useQuery({
    queryKey: ["items", ""],
    queryFn: () => api<Item[]>("/items"),
    enabled: !!invoiceId,
  });
  const { data: singleItem } = useQuery({
    queryKey: ["item", itemId],
    queryFn: () => api<Item>(`/items/${itemId}`),
    enabled: !!itemId,
  });

  const [rows, setRows] = useState<LabelRow[] | null>(null);

  useEffect(() => {
    if (rows) return;
    if (invoiceId && invoice?.lines && items) {
      const itemMap = new Map(items.map((i) => [i.id, i]));
      const seen = new Map<string, LabelRow>();
      for (const line of invoice.lines) {
        const item = itemMap.get(line.itemId);
        if (!item || item.type === "SERVICE") continue;
        const prev = seen.get(item.id);
        const qty = Math.max(1, Math.round(Number(line.quantity)));
        if (prev) prev.copies += qty;
        else
          seen.set(item.id, {
            itemId: item.id,
            name: item.name,
            designNumber: item.designNumber,
            barcode: item.barcode,
            salePricePaise: item.salePricePaise,
            copies: qty,
          });
      }
      setRows([...seen.values()]);
    } else if (itemId && singleItem) {
      setRows([
        {
          itemId: singleItem.id,
          name: singleItem.name,
          designNumber: singleItem.designNumber,
          barcode: singleItem.barcode,
          salePricePaise: singleItem.salePricePaise,
          copies: defaultCopies,
        },
      ]);
    }
  }, [rows, invoiceId, invoice, items, itemId, singleItem, defaultCopies]);

  if (!invoiceId && !itemId)
    return (
      <div className="p-10 text-center text-sm text-slate-400">
        Open this page from a purchase or an item to print labels.
      </div>
    );
  if (!rows) return <div className="p-10 text-center text-sm text-slate-400">Loading labels…</div>;

  const totalLabels = rows.reduce((s, r) => s + (r.barcode ? r.copies : 0), 0);
  const missing = rows.filter((r) => !r.barcode);

  return (
    <div className="mx-auto max-w-4xl bg-white p-6">
      <div className="no-print mb-5 rounded-xl border border-slate-200 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold text-slate-900">
              Barcode labels{invoice ? ` — purchase ${invoice.invoiceNumber}` : ""}
            </h1>
            <p className="text-xs text-slate-500">
              Set copies per item, then print. {totalLabels} label{totalLabels === 1 ? "" : "s"} ready.
            </p>
          </div>
          <button
            onClick={() => window.print()}
            disabled={totalLabels === 0}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:bg-slate-300"
          >
            Print labels
          </button>
        </div>
        <div className="space-y-1.5">
          {rows.map((row) => (
            <div key={row.itemId} className="flex items-center gap-3 text-sm">
              <input
                type="number"
                min={0}
                max={500}
                value={row.copies}
                onChange={(e) =>
                  setRows((rs) =>
                    (rs ?? []).map((r) =>
                      r.itemId === row.itemId
                        ? { ...r, copies: Math.min(500, Math.max(0, parseInt(e.target.value || "0", 10))) }
                        : r
                    )
                  )
                }
                className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-sm"
              />
              <span className="text-slate-700">
                {row.name}
                {row.designNumber && <span className="text-slate-400"> [{row.designNumber}]</span>}
              </span>
              {!row.barcode && <span className="text-xs text-amber-600">no barcode — skipped</span>}
            </div>
          ))}
        </div>
        {missing.length > 0 && (
          <p className="mt-3 text-xs text-amber-600">
            Items without a barcode get one automatically on their next purchase, or from the Items
            page.
          </p>
        )}
      </div>

      <div className="flex flex-wrap content-start gap-[3mm]">
        {rows.flatMap((row) => {
          const barcode = row.barcode;
          return barcode
            ? Array.from({ length: row.copies }, (_, i) => (
                <div
                  key={`${row.itemId}-${i}`}
                  style={{ width: "48mm", height: "27mm", breakInside: "avoid" }}
                  className="flex flex-col items-center justify-center overflow-hidden border border-dashed border-slate-300 px-1 print:border-none"
                >
                  <p className="w-full truncate text-center text-[10px] font-semibold leading-tight text-slate-900">
                    {row.name}
                    {row.designNumber ? ` · ${row.designNumber}` : ""}
                  </p>
                  <BarcodeSvg value={barcode} height={36} />
                  <p className="text-[10px] font-medium text-slate-900">
                    {money(row.salePricePaise)}
                  </p>
                </div>
              ))
            : [];
        })}
      </div>
    </div>
  );
}

export default function PrintLabelsPage() {
  return (
    <Suspense>
      <LabelSheet />
    </Suspense>
  );
}
