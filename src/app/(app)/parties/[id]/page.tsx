"use client";

import { useQuery } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import type { LedgerEntry, Party } from "@/lib/types";
import { formatDate, money } from "@/lib/format";
import { Badge, Button, Card, EmptyState, PageHeader, Td, Th } from "@/components/ui";
import { useSession } from "@/components/shell";
import { PartyForm } from "@/components/party-form";

interface LedgerResponse {
  party: Party;
  openingPaise: number;
  ledger: LedgerEntry[];
  closingBalancePaise: number;
}

export default function PartyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { canWrite } = useSession();
  const [editing, setEditing] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["party", id],
    queryFn: () => api<LedgerResponse>(`/parties/${id}`),
  });

  if (isLoading || !data)
    return <div className="py-20 text-center text-sm text-slate-400">Loading…</div>;

  const { party, ledger, openingPaise, closingBalancePaise } = data;

  return (
    <div>
      <PageHeader
        title={party.name}
        subtitle={[
          party.gstin ?? "Unregistered",
          party.phone,
          party.creditDays ? `${party.creditDays} days credit` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          canWrite && (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              <Pencil size={14} /> Edit
            </Button>
          )
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Balance</p>
          <p
            className={
              "mt-1 text-2xl font-semibold tabular-nums " +
              (closingBalancePaise > 0
                ? "text-emerald-700"
                : closingBalancePaise < 0
                  ? "text-red-600"
                  : "text-slate-900")
            }
          >
            {money(Math.abs(closingBalancePaise))}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            {closingBalancePaise > 0
              ? "they owe you"
              : closingBalancePaise < 0
                ? "you owe them"
                : "settled"}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Opening</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
            {money(Math.abs(openingPaise))}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Entries</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{ledger.length}</p>
        </Card>
      </div>

      <Card>
        <div className="border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-800">Ledger</h2>
        </div>
        {ledger.length === 0 ? (
          <EmptyState title="No transactions yet" />
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Entry</Th>
                <Th>Status</Th>
                <Th right>Amount</Th>
                <Th right>Balance</Th>
              </tr>
            </thead>
            <tbody>
              {ledger.map((entry) => (
                <tr key={`${entry.kind}-${entry.id}`} className="hover:bg-slate-50">
                  <Td>{formatDate(entry.date)}</Td>
                  <Td>
                    {entry.kind === "INVOICE" ? (
                      <Link href={`/invoices/${entry.id}`} className="font-medium text-brand-700 hover:underline">
                        {entry.label}
                      </Link>
                    ) : (
                      entry.label
                    )}
                  </Td>
                  <Td>
                    <Badge value={entry.status} />
                  </Td>
                  <Td right>
                    <span className={entry.deltaPaise >= 0 ? "text-emerald-700" : "text-red-600"}>
                      {entry.deltaPaise >= 0 ? "+" : "−"}
                      {money(Math.abs(entry.deltaPaise))}
                    </span>
                  </Td>
                  <Td right>{money(Math.abs(entry.runningBalancePaise))}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {editing && (
        <PartyForm
          initial={party}
          onClose={() => {
            setEditing(false);
            refetch();
          }}
        />
      )}
    </div>
  );
}
