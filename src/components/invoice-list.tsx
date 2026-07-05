"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import type { Invoice } from "@/lib/types";
import { formatDate, money, STATUS_LABELS } from "@/lib/format";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Select,
  Td,
  Th,
} from "@/components/ui";
import { useSession } from "@/components/shell";

interface ListResponse {
  total: number;
  page: number;
  pageSize: number;
  invoices: Invoice[];
}

export function InvoiceList({ type }: { type: "SALE" | "PURCHASE" }) {
  const { canWrite } = useSession();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);

  const params = new URLSearchParams({ type, page: String(page) });
  if (search) params.set("search", search);
  if (status) params.set("status", status);

  const { data, isLoading } = useQuery({
    queryKey: ["invoices", type, search, status, page],
    queryFn: () => api<ListResponse>(`/invoices?${params.toString()}`),
  });

  const isSale = type === "SALE";
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div>
      <PageHeader
        title={isSale ? "Sales" : "Purchases"}
        subtitle={
          isSale
            ? "GST invoices with gap-free numbering"
            : "Supplier bills — stock comes in, payables go up"
        }
        actions={
          canWrite && (
            <Link href={`/invoices/new?type=${type}`}>
              <Button>
                <Plus size={16} /> {isSale ? "New invoice" : "Record purchase"}
              </Button>
            </Link>
          )
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative max-w-xs flex-1">
          <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
          <Input
            className="pl-9"
            placeholder={isSale ? "Invoice no. or party…" : "Bill no. or supplier…"}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select
          className="w-44"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          <option value="ISSUED">Unpaid</option>
          <option value="PARTIALLY_PAID">Partially paid</option>
          <option value="PAID">Paid</option>
          <option value="CANCELLED">Cancelled</option>
        </Select>
      </div>

      <Card>
        {isLoading ? (
          <EmptyState title="Loading…" />
        ) : !data?.invoices.length ? (
          <EmptyState
            title={isSale ? "No invoices yet" : "No purchases yet"}
            hint={isSale ? "Create your first GST invoice" : "Record a supplier bill to bring stock in"}
          />
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <Th>{isSale ? "Invoice" : "Bill"}</Th>
                <Th>{isSale ? "Party" : "Supplier"}</Th>
                <Th>Date</Th>
                <Th>Status</Th>
                <Th right>Total</Th>
                <Th right>Pending</Th>
              </tr>
            </thead>
            <tbody>
              {data.invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50">
                  <Td>
                    <Link href={`/invoices/${inv.id}`} className="font-medium text-brand-700 hover:underline">
                      {inv.invoiceNumber}
                    </Link>
                  </Td>
                  <Td>{(inv.party as { name?: string })?.name}</Td>
                  <Td>{formatDate(inv.invoiceDate)}</Td>
                  <Td>
                    <Badge value={inv.status} label={STATUS_LABELS[inv.status]} />
                  </Td>
                  <Td right>{money(inv.grandTotalPaise)}</Td>
                  <Td right>
                    {inv.status === "CANCELLED" ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      money(inv.grandTotalPaise - inv.amountPaidPaise)
                    )}
                  </Td>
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
