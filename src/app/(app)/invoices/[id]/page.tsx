"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Printer, ScanBarcode, Wallet } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import type { Invoice } from "@/lib/types";
import { formatDate, money, STATUS_LABELS, toInputDate } from "@/lib/format";
import {
  Badge,
  Button,
  Card,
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

function RecordPaymentModal({ invoice, onClose }: { invoice: Invoice; onClose: () => void }) {
  const qc = useQueryClient();
  const pending = invoice.grandTotalPaise - invoice.amountPaidPaise;
  const [amountRupees, setAmountRupees] = useState(String(pending / 100));
  const [mode, setMode] = useState("UPI");
  const [date, setDate] = useState(toInputDate(new Date()));
  const [reference, setReference] = useState("");

  const mutation = useMutation({
    mutationFn: () => {
      const amountPaise = Math.round(parseFloat(amountRupees) * 100);
      return api("/payments", {
        method: "POST",
        body: {
          direction: invoice.type === "SALE" ? "IN" : "OUT",
          partyId: invoice.partyId,
          amountPaise,
          mode,
          date,
          reference: reference || undefined,
          allocations: [{ invoiceId: invoice.id, amountPaise }],
        },
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invoice", invoice.id] });
      qc.invalidateQueries({ queryKey: ["invoices"] });
      onClose();
    },
  });

  return (
    <Modal
      title={invoice.type === "SALE" ? "Record payment received" : "Record payment made"}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="space-y-3"
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Amount (₹)" hint={`Pending: ${money(pending)}`}>
            <Input
              type="number"
              min="0.01"
              step="0.01"
              max={pending / 100}
              value={amountRupees}
              onChange={(e) => setAmountRupees(e.target.value)}
              required
              autoFocus
            />
          </Field>
          <Field label="Mode">
            <Select value={mode} onChange={(e) => setMode(e.target.value)}>
              {["UPI", "CASH", "BANK", "CHEQUE", "CARD"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label="Reference (optional)">
            <Input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="UTR / cheque no."
            />
          </Field>
        </div>
        <ErrorNote error={mutation.error} />
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Saving…" : "Record payment"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { canWrite, isAdmin } = useSession();
  const [paying, setPaying] = useState(false);

  const { data: invoice, isLoading } = useQuery({
    queryKey: ["invoice", id],
    queryFn: () => api<Invoice>(`/invoices/${id}`),
  });

  const cancel = useMutation({
    mutationFn: () => api(`/invoices/${id}/cancel`, { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invoice", id] });
      qc.invalidateQueries({ queryKey: ["invoices"] });
    },
  });

  if (isLoading || !invoice)
    return <div className="py-20 text-center text-sm text-slate-400">Loading…</div>;

  const isSale = invoice.type === "SALE";
  const pending = invoice.grandTotalPaise - invoice.amountPaidPaise;
  const intra = invoice.supplyType === "INTRA";

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title={invoice.invoiceNumber}
        subtitle={`${isSale ? "Sale invoice" : "Purchase"} · ${formatDate(invoice.invoiceDate)} · ${
          (invoice.party as { name?: string })?.name
        }`}
        actions={
          <>
            {isSale ? (
              <Link href={`/print/invoice/${invoice.id}`} target="_blank">
                <Button variant="secondary">
                  <Printer size={15} /> Print / PDF
                </Button>
              </Link>
            ) : (
              invoice.status !== "CANCELLED" && (
                <Link href={`/print/labels?invoice=${invoice.id}`} target="_blank">
                  <Button variant="secondary">
                    <ScanBarcode size={15} /> Print barcode labels
                  </Button>
                </Link>
              )
            )}
            {canWrite && invoice.status !== "CANCELLED" && pending > 0 && (
              <Button onClick={() => setPaying(true)}>
                <Wallet size={15} /> Record payment
              </Button>
            )}
            {isAdmin && invoice.status !== "CANCELLED" && (
              <Button
                variant="danger"
                onClick={() => {
                  if (confirm("Cancel this invoice? The number stays used and stock reverses. This is logged."))
                    cancel.mutate();
                }}
              >
                <Ban size={15} /> Cancel
              </Button>
            )}
          </>
        }
      />

      <ErrorNote error={cancel.error} />

      <div className="mb-4 flex items-center gap-3">
        <Badge value={invoice.status} label={STATUS_LABELS[invoice.status]} />
        {invoice.dueDate && invoice.status !== "PAID" && invoice.status !== "CANCELLED" && (
          <span className="text-xs text-slate-500">Due {formatDate(invoice.dueDate)}</span>
        )}
        <span className="text-xs text-slate-400">
          {intra ? "Within-state (CGST + SGST)" : "Inter-state (IGST)"}
        </span>
      </div>

      <Card>
        <table className="w-full">
          <thead>
            <tr>
              <Th>Item</Th>
              <Th>HSN</Th>
              <Th right>Qty</Th>
              <Th right>Rate</Th>
              <Th right>Taxable</Th>
              <Th right>GST</Th>
              <Th right>Total</Th>
            </tr>
          </thead>
          <tbody>
            {invoice.lines?.map((line) => (
              <tr key={line.id}>
                <Td>{line.description}</Td>
                <Td>{line.hsnOrSac || "—"}</Td>
                <Td right>
                  {Number(line.quantity)} {line.unit}
                </Td>
                <Td right>{money(line.ratePaise)}</Td>
                <Td right>{money(line.taxableValuePaise)}</Td>
                <Td right>
                  {money(line.cgstPaise + line.sgstPaise + line.igstPaise)}
                  <span className="block text-[10px] text-slate-400">
                    {Number(line.taxRatePercent)}%
                  </span>
                </Td>
                <Td right>{money(line.lineTotalPaise)}</Td>
              </tr>
            ))}
            <tr>
              <Td colSpan={4} />
              <Td right className="font-medium">
                {money(invoice.subtotalPaise)}
              </Td>
              <Td right className="font-medium">
                {money(invoice.totalCgstPaise + invoice.totalSgstPaise + invoice.totalIgstPaise)}
              </Td>
              <Td right className="text-base font-semibold">
                {money(invoice.grandTotalPaise)}
              </Td>
            </tr>
          </tbody>
        </table>
        <div className="flex justify-between border-t border-slate-100 px-4 py-3 text-sm">
          <div className="text-slate-500">
            {intra ? (
              <>
                CGST {money(invoice.totalCgstPaise)} · SGST {money(invoice.totalSgstPaise)}
              </>
            ) : (
              <>IGST {money(invoice.totalIgstPaise)}</>
            )}
            {invoice.roundOffPaise !== 0 && (
              <>
                {" "}
                · Round off {invoice.roundOffPaise > 0 ? "+" : "−"}
                {money(Math.abs(invoice.roundOffPaise))}
              </>
            )}
          </div>
          <div>
            Paid <span className="font-medium text-emerald-700">{money(invoice.amountPaidPaise)}</span>
            {" · "}Pending{" "}
            <span className={pending > 0 ? "font-medium text-red-600" : "font-medium text-slate-500"}>
              {money(pending)}
            </span>
          </div>
        </div>
      </Card>

      {invoice.notes && <p className="mt-3 text-sm text-slate-500">Notes: {invoice.notes}</p>}

      {!!invoice.images?.length && (
        <Card className="mt-4 p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-800">Product photos</h2>
          <div className="flex flex-wrap gap-3">
            {invoice.images.map((img) => (
              <a key={img.id} href={img.url} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url}
                  alt="Product photo"
                  className="h-28 w-28 rounded-lg border border-slate-200 object-cover transition hover:opacity-80"
                />
              </a>
            ))}
          </div>
        </Card>
      )}

      {!!invoice.allocations?.length && (
        <Card className="mt-4">
          <div className="border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-semibold text-slate-800">Payments against this {isSale ? "invoice" : "bill"}</h2>
          </div>
          <table className="w-full">
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Mode</Th>
                <Th>Reference</Th>
                <Th>Status</Th>
                <Th right>Amount</Th>
              </tr>
            </thead>
            <tbody>
              {invoice.allocations.map((alloc) => (
                <tr key={alloc.id}>
                  <Td>{formatDate(alloc.payment.date)}</Td>
                  <Td>{alloc.payment.mode}</Td>
                  <Td>{alloc.payment.reference ?? "—"}</Td>
                  <Td>
                    <Badge value={alloc.payment.status} />
                  </Td>
                  <Td right>{money(alloc.amountPaise)}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <button
        onClick={() => router.push(`/activity?entity=Invoice&entityId=${invoice.id}`)}
        className="mt-4 text-xs font-medium text-brand-700 hover:underline"
      >
        View full change history of this document →
      </button>

      {paying && <RecordPaymentModal invoice={invoice} onClose={() => setPaying(false)} />}
    </div>
  );
}
