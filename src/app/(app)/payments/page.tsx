"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import type { Payment } from "@/lib/types";
import { formatDate, money } from "@/lib/format";
import { Badge, Button, Card, EmptyState, PageHeader, Select, Td, Th } from "@/components/ui";
import { useSession } from "@/components/shell";

interface ListResponse {
  total: number;
  page: number;
  pageSize: number;
  payments: Payment[];
}

export default function PaymentsPage() {
  const { canWrite, isAdmin } = useSession();
  const qc = useQueryClient();
  const [direction, setDirection] = useState("");
  const [page, setPage] = useState(1);

  const params = new URLSearchParams({ page: String(page) });
  if (direction) params.set("direction", direction);

  const { data, isLoading } = useQuery({
    queryKey: ["payments", direction, page],
    queryFn: () => api<ListResponse>(`/payments?${params.toString()}`),
  });

  const cancel = useMutation({
    mutationFn: (id: string) => api(`/payments/${id}/cancel`, { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["payments"] });
      qc.invalidateQueries({ queryKey: ["invoices"] });
    },
  });

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div>
      <PageHeader
        title="Payments"
        subtitle="Money in and out, allocated against invoices"
        actions={
          canWrite && (
            <Link href="/payments/new">
              <Button>
                <Plus size={16} /> Record payment
              </Button>
            </Link>
          )
        }
      />

      <div className="mb-4">
        <Select
          className="w-44"
          value={direction}
          onChange={(e) => {
            setDirection(e.target.value);
            setPage(1);
          }}
        >
          <option value="">In & out</option>
          <option value="IN">Received (in)</option>
          <option value="OUT">Paid (out)</option>
        </Select>
      </div>

      <Card>
        {isLoading ? (
          <EmptyState title="Loading…" />
        ) : !data?.payments.length ? (
          <EmptyState title="No payments yet" hint="Record a receipt or payment to see it here" />
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Party</Th>
                <Th>Direction</Th>
                <Th>Mode</Th>
                <Th>Against</Th>
                <Th right>Amount</Th>
                {isAdmin && <Th />}
              </tr>
            </thead>
            <tbody>
              {data.payments.map((payment) => (
                <tr key={payment.id} className="hover:bg-slate-50">
                  <Td>{formatDate(payment.date)}</Td>
                  <Td>
                    <span className="font-medium text-slate-800">{payment.party?.name}</span>
                    {payment.reference && (
                      <span className="ml-2 text-xs text-slate-400">{payment.reference}</span>
                    )}
                  </Td>
                  <Td>
                    <span
                      className={
                        payment.direction === "IN"
                          ? "font-medium text-emerald-700"
                          : "font-medium text-red-600"
                      }
                    >
                      {payment.direction === "IN" ? "Received" : "Paid"}
                    </span>
                  </Td>
                  <Td>{payment.mode}</Td>
                  <Td>
                    {payment.allocations?.length ? (
                      payment.allocations.map((a) => (
                        <Link
                          key={a.id}
                          href={`/invoices/${a.invoice.id ?? ""}`}
                          className="mr-2 text-brand-700 hover:underline"
                        >
                          {a.invoice.invoiceNumber}
                        </Link>
                      ))
                    ) : (
                      <span className="text-slate-400">On account</span>
                    )}
                  </Td>
                  <Td right>
                    <span className={payment.status === "CANCELLED" ? "line-through opacity-50" : ""}>
                      {money(payment.amountPaise)}
                    </span>
                    {payment.status === "CANCELLED" && (
                      <span className="ml-1.5">
                        <Badge value="CANCELLED" label="Cancelled" />
                      </span>
                    )}
                  </Td>
                  {isAdmin && (
                    <Td right>
                      {payment.status === "ACTIVE" && (
                        <button
                          title="Cancel payment (logged)"
                          onClick={() => {
                            if (confirm("Cancel this payment? Invoice balances reverse. This is logged."))
                              cancel.mutate(payment.id);
                          }}
                          className="rounded p-1 text-slate-300 hover:bg-red-50 hover:text-red-500"
                        >
                          <Ban size={14} />
                        </button>
                      )}
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {pages > 1 && (
        <div className="mt-3 flex items-center justify-end gap-2 text-sm">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            ← Prev
          </Button>
          <span className="text-slate-500">
            {page} / {pages}
          </span>
          <Button variant="secondary" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
            Next →
          </Button>
        </div>
      )}
    </div>
  );
}
