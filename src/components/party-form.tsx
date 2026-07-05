"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api";
import type { Party } from "@/lib/types";
import { Button, ErrorNote, Field, Input, Modal, Select } from "@/components/ui";

const emptyForm = {
  name: "",
  type: "CUSTOMER" as Party["type"],
  gstin: "",
  stateCode: "24",
  billingAddress: "",
  phone: "",
  creditDays: 0,
  openingBalancePaise: 0,
  balanceType: "RECEIVABLE" as Party["balanceType"],
};

export function PartyForm({
  initial,
  onClose,
}: {
  initial?: Party;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const { data: states } = useQuery({
    queryKey: ["states"],
    queryFn: () => api<Record<string, string>>("/states"),
  });
  const [form, setForm] = useState(
    initial
      ? {
          name: initial.name,
          type: initial.type,
          gstin: initial.gstin ?? "",
          stateCode: initial.stateCode,
          billingAddress: initial.billingAddress ?? "",
          phone: initial.phone ?? "",
          creditDays: initial.creditDays,
          openingBalancePaise: initial.openingBalancePaise,
          balanceType: initial.balanceType,
        }
      : emptyForm
  );
  const [openingRupees, setOpeningRupees] = useState(
    initial ? String(initial.openingBalancePaise / 100) : "0"
  );

  const mutation = useMutation({
    mutationFn: (body: typeof form) =>
      initial
        ? api(`/parties/${initial.id}`, { method: "PATCH", body })
        : api("/parties", { method: "POST", body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["parties"] });
      onClose();
    },
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    mutation.mutate({
      ...form,
      gstin: form.gstin || undefined,
      billingAddress: form.billingAddress || undefined,
      phone: form.phone || undefined,
      openingBalancePaise: Math.round(parseFloat(openingRupees || "0") * 100),
    } as typeof form);
  }

  return (
    <Modal title={initial ? `Edit ${initial.name}` : "Add party"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="Name">
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            <Select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value as Party["type"] })}
            >
              <option value="CUSTOMER">Customer</option>
              <option value="SUPPLIER">Supplier</option>
              <option value="BOTH">Both</option>
            </Select>
          </Field>
          <Field label="Credit days" hint="Due date auto-sets from this">
            <Input
              type="number"
              min={0}
              max={365}
              value={form.creditDays}
              onChange={(e) => setForm({ ...form, creditDays: parseInt(e.target.value || "0", 10) })}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="GSTIN (optional)">
            <Input
              value={form.gstin}
              onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
              maxLength={15}
            />
          </Field>
          <Field label="State">
            <Select value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value })}>
              {states &&
                Object.entries(states).map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Phone (optional)">
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field label="Address (optional)">
            <Input
              value={form.billingAddress}
              onChange={(e) => setForm({ ...form, billingAddress: e.target.value })}
            />
          </Field>
        </div>
        {!initial && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Opening balance (₹)">
              <Input
                type="number"
                min={0}
                step="0.01"
                value={openingRupees}
                onChange={(e) => setOpeningRupees(e.target.value)}
              />
            </Field>
            <Field label="They…">
              <Select
                value={form.balanceType}
                onChange={(e) =>
                  setForm({ ...form, balanceType: e.target.value as Party["balanceType"] })
                }
              >
                <option value="RECEIVABLE">owe us (receivable)</option>
                <option value="PAYABLE">are owed by us (payable)</option>
              </Select>
            </Field>
          </div>
        )}
        <ErrorNote error={mutation.error} />
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Saving…" : initial ? "Save changes" : "Add party"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
