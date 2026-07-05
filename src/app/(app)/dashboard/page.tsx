"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight, IndianRupee, PackageX } from "lucide-react";
import Link from "next/link";
import { api } from "@/lib/api";
import type { DashboardData } from "@/lib/types";
import { formatDate, formatDateTime, money, moneyCompact } from "@/lib/format";
import { Badge, Card, EmptyState, PageHeader, Td, Th } from "@/components/ui";
import { useSession } from "@/components/shell";

function Stat({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "good" | "bad";
}) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p
        className={
          "mt-1 text-2xl font-semibold tabular-nums " +
          (tone === "good" ? "text-emerald-700" : tone === "bad" ? "text-red-600" : "text-slate-900")
        }
      >
        {value}
      </p>
      {sub && <p className="mt-0.5 text-xs text-slate-400">{sub}</p>}
    </Card>
  );
}

export default function DashboardPage() {
  const { me } = useSession();
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api<DashboardData>("/dashboard"),
    refetchInterval: 30_000,
  });

  if (isLoading || !data)
    return <div className="py-20 text-center text-sm text-slate-400">Loading dashboard…</div>;

  return (
    <div>
      <PageHeader title={`Namaste, ${me.name.split(" ")[0]}`} subtitle="Here's your business right now" />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          label="Today's sales"
          value={moneyCompact(data.todaySalesPaise)}
          sub={`${data.todaySalesCount} invoice${data.todaySalesCount === 1 ? "" : "s"}`}
        />
        <Stat
          label="This month"
          value={moneyCompact(data.monthSalesPaise)}
          sub={`${data.monthSalesCount} sales · ${data.monthPurchasesCount} purchases`}
        />
        <Stat label="To collect" value={moneyCompact(data.totalReceivablePaise)} tone="good" />
        <Stat label="To pay" value={moneyCompact(data.totalPayablePaise)} tone="bad" />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <IndianRupee size={15} className="text-red-500" />
              Overdue collections
              {data.overdueTotalPaise > 0 && (
                <span className="text-xs font-normal text-red-600">
                  {money(data.overdueTotalPaise)} pending
                </span>
              )}
            </h2>
          </div>
          {data.overdueInvoices.length === 0 ? (
            <EmptyState title="Nothing overdue" hint="Invoices past their credit period show up here" />
          ) : (
            <table className="w-full">
              <thead>
                <tr>
                  <Th>Invoice</Th>
                  <Th>Party</Th>
                  <Th>Due</Th>
                  <Th right>Pending</Th>
                </tr>
              </thead>
              <tbody>
                {data.overdueInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <Td>
                      <Link href={`/invoices/${inv.id}`} className="font-medium text-brand-700 hover:underline">
                        {inv.invoiceNumber}
                      </Link>
                    </Td>
                    <Td>{(inv.party as { name?: string })?.name}</Td>
                    <Td>{inv.dueDate ? formatDate(inv.dueDate) : "—"}</Td>
                    <Td right>{money(inv.grandTotalPaise - inv.amountPaidPaise)}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card>
          <div className="border-b border-slate-100 px-4 py-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <PackageX size={15} className="text-amber-500" /> Low stock
            </h2>
          </div>
          {data.lowStock.length === 0 ? (
            <EmptyState title="Stock levels are healthy" />
          ) : (
            <table className="w-full">
              <thead>
                <tr>
                  <Th>Item</Th>
                  <Th>Design</Th>
                  <Th right>In stock</Th>
                </tr>
              </thead>
              <tbody>
                {data.lowStock.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <Td>
                      <Link href="/items" className="font-medium text-slate-800 hover:underline">
                        {item.name}
                      </Link>
                    </Td>
                    <Td>{item.designNumber ?? "—"}</Td>
                    <Td right>
                      <span className={item.stockQty <= 0 ? "font-semibold text-red-600" : ""}>
                        {item.stockQty} {item.unit}
                      </span>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-800">Recent activity</h2>
          <Link href="/activity" className="text-xs font-medium text-brand-700 hover:underline">
            View all →
          </Link>
        </div>
        {data.recentActivity.length === 0 ? (
          <EmptyState title="No activity yet" hint="Every change in your business is recorded here" />
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.recentActivity.map((entry) => (
              <li key={entry.id} className="flex items-center gap-3 px-4 py-2.5">
                <Badge value={entry.action} />
                <span className="flex-1 truncate text-sm text-slate-700">{entry.summary}</span>
                <span className="shrink-0 text-xs text-slate-400">
                  {entry.actor.name} · {formatDateTime(entry.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="mt-4 flex items-center gap-2 text-xs text-slate-400">
        <ArrowUpRight size={13} className="text-emerald-500" /> Sales
        <ArrowDownLeft size={13} className="text-red-400" /> Purchases — every edit and
        cancellation is permanently logged in{" "}
        <Link href="/activity" className="font-medium text-brand-700 hover:underline">
          Activity
        </Link>
      </div>
    </div>
  );
}
