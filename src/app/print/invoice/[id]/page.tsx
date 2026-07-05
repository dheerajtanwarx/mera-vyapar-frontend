"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";
import type { Invoice } from "@/lib/types";
import { amountInWords, formatDate, money } from "@/lib/format";

/**
 * Printable tax invoice carrying the Rule 46 essentials: supplier name/GSTIN/
 * address, sequential number + date, buyer details, place of supply, per-line
 * HSN/qty/rate/taxable value, tax split CGST+SGST or IGST, and totals.
 * Use the browser's Print → Save as PDF; identical output on every device.
 */
export default function PrintInvoicePage() {
  const { id } = useParams<{ id: string }>();
  const { data: invoice } = useQuery({
    queryKey: ["invoice", id],
    queryFn: () => api<Invoice>(`/invoices/${id}`),
  });

  if (!invoice)
    return <div className="p-10 text-center text-sm text-slate-400">Loading invoice…</div>;

  const company = invoice.company;
  const party = invoice.party as {
    name: string;
    gstin: string | null;
    billingAddress: string | null;
    stateCode: string;
    phone: string | null;
  };
  const intra = invoice.supplyType === "INTRA";
  const totalTax = invoice.totalCgstPaise + invoice.totalSgstPaise + invoice.totalIgstPaise;

  return (
    <div className="mx-auto max-w-3xl bg-white p-8 text-[13px] leading-snug text-slate-900">
      <div className="no-print mb-4 flex justify-end gap-2">
        <button
          onClick={() => window.print()}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
        >
          Print / Save as PDF
        </button>
      </div>

      {invoice.status === "CANCELLED" && (
        <div className="mb-4 border-2 border-red-500 p-2 text-center text-lg font-bold uppercase tracking-widest text-red-600">
          Cancelled
        </div>
      )}

      <div className="border-2 border-slate-800">
        {/* Header */}
        <div className="flex items-start justify-between border-b-2 border-slate-800 p-4">
          <div>
            <h1 className="text-xl font-bold">{company?.tradeName || company?.legalName}</h1>
            {company?.tradeName && <p className="text-slate-600">{company.legalName}</p>}
            <p className="mt-1 text-slate-600">
              {[company?.addressLine, company?.city, company?.pincode].filter(Boolean).join(", ")}
            </p>
            {company?.phone && <p className="text-slate-600">Ph: {company.phone}</p>}
            <p className="mt-1 font-semibold">
              {company?.gstin ? `GSTIN: ${company.gstin}` : "Unregistered"}
            </p>
          </div>
          <div className="text-right">
            <h2 className="text-lg font-bold uppercase tracking-wide">Tax Invoice</h2>
            <table className="mt-2 ml-auto text-left">
              <tbody>
                <tr>
                  <td className="pr-3 text-slate-500">Invoice No.</td>
                  <td className="font-semibold">{invoice.invoiceNumber}</td>
                </tr>
                <tr>
                  <td className="pr-3 text-slate-500">Date</td>
                  <td>{formatDate(invoice.invoiceDate)}</td>
                </tr>
                {invoice.dueDate && (
                  <tr>
                    <td className="pr-3 text-slate-500">Due date</td>
                    <td>{formatDate(invoice.dueDate)}</td>
                  </tr>
                )}
                <tr>
                  <td className="pr-3 text-slate-500">Place of supply</td>
                  <td>{invoice.placeOfSupplyStateCode}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Buyer */}
        <div className="border-b-2 border-slate-800 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Bill to</p>
          <p className="mt-0.5 text-base font-semibold">{party?.name}</p>
          {party?.billingAddress && <p className="text-slate-600">{party.billingAddress}</p>}
          <p className="text-slate-600">
            {party?.gstin ? `GSTIN: ${party.gstin}` : "Unregistered"} · State {party?.stateCode}
            {party?.phone ? ` · Ph: ${party.phone}` : ""}
          </p>
        </div>

        {/* Lines */}
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-800 text-left text-xs uppercase tracking-wide">
              <th className="p-2">#</th>
              <th className="p-2">Description</th>
              <th className="p-2">HSN</th>
              <th className="p-2 text-right">Qty</th>
              <th className="p-2 text-right">Rate</th>
              <th className="p-2 text-right">Taxable</th>
              {intra ? (
                <>
                  <th className="p-2 text-right">CGST</th>
                  <th className="p-2 text-right">SGST</th>
                </>
              ) : (
                <th className="p-2 text-right">IGST</th>
              )}
              <th className="p-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lines?.map((line, i) => (
              <tr key={line.id} className="border-b border-slate-200">
                <td className="p-2">{i + 1}</td>
                <td className="p-2">{line.description}</td>
                <td className="p-2">{line.hsnOrSac || "—"}</td>
                <td className="p-2 text-right">
                  {Number(line.quantity)} {line.unit}
                </td>
                <td className="p-2 text-right">{money(line.ratePaise)}</td>
                <td className="p-2 text-right">{money(line.taxableValuePaise)}</td>
                {intra ? (
                  <>
                    <td className="p-2 text-right">
                      {money(line.cgstPaise)}
                      <span className="block text-[10px] text-slate-400">
                        @{Number(line.taxRatePercent) / 2}%
                      </span>
                    </td>
                    <td className="p-2 text-right">
                      {money(line.sgstPaise)}
                      <span className="block text-[10px] text-slate-400">
                        @{Number(line.taxRatePercent) / 2}%
                      </span>
                    </td>
                  </>
                ) : (
                  <td className="p-2 text-right">
                    {money(line.igstPaise)}
                    <span className="block text-[10px] text-slate-400">
                      @{Number(line.taxRatePercent)}%
                    </span>
                  </td>
                )}
                <td className="p-2 text-right">{money(line.lineTotalPaise)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals */}
        <div className="flex border-t-2 border-slate-800">
          <div className="flex-1 border-r border-slate-300 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Amount in words
            </p>
            <p className="mt-1 font-medium">{amountInWords(invoice.grandTotalPaise)}</p>
            {invoice.notes && (
              <p className="mt-3 text-xs text-slate-500">Notes: {invoice.notes}</p>
            )}
          </div>
          <div className="w-64 p-4">
            <dl className="space-y-1">
              <div className="flex justify-between">
                <dt className="text-slate-500">Taxable value</dt>
                <dd>{money(invoice.subtotalPaise)}</dd>
              </div>
              {intra ? (
                <>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">CGST</dt>
                    <dd>{money(invoice.totalCgstPaise)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">SGST</dt>
                    <dd>{money(invoice.totalSgstPaise)}</dd>
                  </div>
                </>
              ) : (
                <div className="flex justify-between">
                  <dt className="text-slate-500">IGST</dt>
                  <dd>{money(invoice.totalIgstPaise)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-slate-500">Total tax</dt>
                <dd>{money(totalTax)}</dd>
              </div>
              {invoice.roundOffPaise !== 0 && (
                <div className="flex justify-between">
                  <dt className="text-slate-500">Round off</dt>
                  <dd>
                    {invoice.roundOffPaise > 0 ? "+" : "−"}
                    {money(Math.abs(invoice.roundOffPaise))}
                  </dd>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-800 pt-1 text-base font-bold">
                <dt>Grand total</dt>
                <dd>{money(invoice.grandTotalPaise)}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Signature */}
        <div className="flex items-end justify-between border-t-2 border-slate-800 p-4">
          <p className="text-xs text-slate-400">
            This is a computer-generated invoice. E. & O.E.
          </p>
          <div className="text-center">
            <div className="h-14" />
            <p className="border-t border-slate-400 px-6 pt-1 text-xs">
              For {company?.tradeName || company?.legalName} · Authorised signatory
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
