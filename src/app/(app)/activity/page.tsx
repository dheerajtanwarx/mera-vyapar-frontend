"use client";

import { useQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { api } from "@/lib/api";
import type { ActivityEntry } from "@/lib/types";
import { formatDateTime } from "@/lib/format";
import { Badge, Button, Card, EmptyState, PageHeader, Select } from "@/components/ui";

interface ListResponse {
  total: number;
  page: number;
  pageSize: number;
  entries: ActivityEntry[];
}

function DiffView({ entry }: { entry: ActivityEntry }) {
  const before = entry.before as Record<string, unknown> | null;
  const after = entry.after as Record<string, unknown> | null;

  if (!before && !after) return null;

  // Show only fields that changed (for UPDATE); otherwise a compact dump
  const keys =
    before && after
      ? Object.keys({ ...before, ...after }).filter(
          (k) =>
            JSON.stringify(before[k]) !== JSON.stringify(after[k]) &&
            !["updatedAt", "lines", "party", "allocations"].includes(k)
        )
      : [];

  return (
    <div className="mt-2 overflow-x-auto rounded-lg bg-slate-50 p-3 text-xs">
      {before && after && keys.length > 0 ? (
        <table className="w-full">
          <thead>
            <tr className="text-left text-slate-400">
              <th className="pr-4 font-medium">Field</th>
              <th className="pr-4 font-medium">Before</th>
              <th className="font-medium">After</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k} className="align-top">
                <td className="pr-4 font-medium text-slate-600">{k}</td>
                <td className="pr-4 text-red-600 line-through">
                  {JSON.stringify(before[k]) ?? "—"}
                </td>
                <td className="text-emerald-700">{JSON.stringify(after[k]) ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap text-slate-500">
          {JSON.stringify(after ?? before, null, 2)}
        </pre>
      )}
    </div>
  );
}

function ActivityInner() {
  const searchParams = useSearchParams();
  const [entity, setEntity] = useState(searchParams.get("entity") ?? "");
  const entityId = searchParams.get("entityId") ?? "";
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);

  const params = new URLSearchParams({ page: String(page) });
  if (entity) params.set("entity", entity);
  if (entityId) params.set("entityId", entityId);

  const { data, isLoading } = useQuery({
    queryKey: ["activity", entity, entityId, page],
    queryFn: () => api<ListResponse>(`/activity?${params.toString()}`),
  });

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Activity"
        subtitle="Append-only record of every change — nothing can be silently edited or deleted"
      />

      <div className="mb-4 flex items-center gap-2">
        <Select
          className="w-48"
          value={entity}
          onChange={(e) => {
            setEntity(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Everything</option>
          <option value="Invoice">Invoices</option>
          <option value="Payment">Payments</option>
          <option value="Party">Parties</option>
          <option value="Item">Items</option>
          <option value="Company">Company</option>
          <option value="CompanyUser">Team</option>
        </Select>
        {entityId && (
          <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-800">
            Filtered to one document
          </span>
        )}
      </div>

      <Card>
        {isLoading ? (
          <EmptyState title="Loading…" />
        ) : !data?.entries.length ? (
          <EmptyState title="No activity yet" />
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.entries.map((entry) => (
              <li key={entry.id} className="px-4 py-3">
                <button
                  className="flex w-full items-center gap-3 text-left"
                  onClick={() => setOpen(open === entry.id ? null : entry.id)}
                >
                  <Badge value={entry.action} />
                  <span className="flex-1 text-sm text-slate-700">{entry.summary}</span>
                  <span className="shrink-0 text-xs text-slate-400">
                    {entry.actor.name} · {formatDateTime(entry.createdAt)}
                  </span>
                </button>
                {open === entry.id && <DiffView entry={entry} />}
              </li>
            ))}
          </ul>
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

      <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-400">
        <ShieldCheck size={13} className="text-brand-600" />
        The audit log is append-only at the database layer — there is no API to edit or delete it.
      </p>
    </div>
  );
}

export default function ActivityPage() {
  return (
    <Suspense>
      <ActivityInner />
    </Suspense>
  );
}
