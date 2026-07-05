"use client";

import { useQuery } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import type { Party } from "@/lib/types";
import { money } from "@/lib/format";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Td, Th } from "@/components/ui";
import { useSession } from "@/components/shell";
import { PartyForm } from "@/components/party-form";

export default function PartiesPage() {
  const { canWrite } = useSession();
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<null | { party?: Party }>(null);

  const { data: parties, isLoading } = useQuery({
    queryKey: ["parties", search],
    queryFn: () => api<Party[]>(`/parties${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  });

  return (
    <div>
      <PageHeader
        title="Parties"
        subtitle="Customers and suppliers with live balances"
        actions={
          canWrite && (
            <Button onClick={() => setModal({})}>
              <Plus size={16} /> Add party
            </Button>
          )
        }
      />

      <div className="relative mb-4 max-w-sm">
        <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
        <Input
          className="pl-9"
          placeholder="Search name, phone, GSTIN…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <Card>
        {isLoading ? (
          <EmptyState title="Loading…" />
        ) : !parties?.length ? (
          <EmptyState title="No parties yet" hint="Add your customers and suppliers to start billing" />
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Type</Th>
                <Th>GSTIN</Th>
                <Th>Credit</Th>
                <Th right>Balance</Th>
              </tr>
            </thead>
            <tbody>
              {parties.map((party) => (
                <tr key={party.id} className="hover:bg-slate-50">
                  <Td>
                    <Link href={`/parties/${party.id}`} className="font-medium text-brand-700 hover:underline">
                      {party.name}
                    </Link>
                    {party.phone && <span className="ml-2 text-xs text-slate-400">{party.phone}</span>}
                  </Td>
                  <Td>
                    <Badge value={party.type} label={party.type.toLowerCase()} />
                  </Td>
                  <Td>{party.gstin ?? <span className="text-slate-400">Unregistered</span>}</Td>
                  <Td>{party.creditDays ? `${party.creditDays} days` : "—"}</Td>
                  <Td right>
                    <span
                      className={
                        (party.balancePaise ?? 0) > 0
                          ? "font-medium text-emerald-700"
                          : (party.balancePaise ?? 0) < 0
                            ? "font-medium text-red-600"
                            : "text-slate-400"
                      }
                    >
                      {money(Math.abs(party.balancePaise ?? 0))}
                      {(party.balancePaise ?? 0) > 0 ? " ↓" : (party.balancePaise ?? 0) < 0 ? " ↑" : ""}
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <p className="mt-2 text-xs text-slate-400">↓ they owe you · ↑ you owe them</p>

      {modal && <PartyForm initial={modal.party} onClose={() => setModal(null)} />}
    </div>
  );
}
