"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Company, Role } from "@/lib/types";
import {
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

interface Member {
  id: string;
  role: Role;
  user: { id: string; name: string; email: string };
}

function AddMemberModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"ADMIN" | "BILLER" | "VIEWER">("BILLER");

  const mutation = useMutation({
    mutationFn: () =>
      api("/companies/current/users", { method: "POST", body: { email, role } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["members"] });
      onClose();
    },
  });

  return (
    <Modal title="Add team member" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="space-y-3"
      >
        <Field label="Their email" hint="They must already have a MeraVyapar account">
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </Field>
        <Field label="Role">
          <Select value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
            <option value="ADMIN">Admin — everything except team management</option>
            <option value="BILLER">Biller — create invoices & payments</option>
            <option value="VIEWER">Viewer — read-only</option>
          </Select>
        </Field>
        <ErrorNote error={mutation.error} />
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? "Adding…" : "Add member"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function SettingsPage() {
  const { role, isAdmin } = useSession();
  const qc = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [saved, setSaved] = useState(false);

  const { data: company } = useQuery({
    queryKey: ["company"],
    queryFn: () => api<Company>("/companies/current"),
  });
  const { data: members } = useQuery({
    queryKey: ["members"],
    queryFn: () => api<Member[]>("/companies/current/users"),
  });

  const [form, setForm] = useState({
    legalName: "",
    tradeName: "",
    gstin: "",
    addressLine: "",
    city: "",
    pincode: "",
    phone: "",
    invoicePrefix: "INV",
  });

  useEffect(() => {
    if (company)
      setForm({
        legalName: company.legalName,
        tradeName: company.tradeName ?? "",
        gstin: company.gstin ?? "",
        addressLine: company.addressLine ?? "",
        city: company.city ?? "",
        pincode: company.pincode ?? "",
        phone: company.phone ?? "",
        invoicePrefix: company.invoicePrefix,
      });
  }, [company]);

  const save = useMutation({
    mutationFn: () =>
      api("/companies/current", {
        method: "PATCH",
        body: {
          ...form,
          tradeName: form.tradeName || undefined,
          gstin: form.gstin || null,
          addressLine: form.addressLine || undefined,
          city: form.city || undefined,
          pincode: form.pincode || undefined,
          phone: form.phone || undefined,
        },
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["company"] });
      qc.invalidateQueries({ queryKey: ["me"] });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
  });

  const changeRole = useMutation({
    mutationFn: ({ id, newRole }: { id: string; newRole: string }) =>
      api(`/companies/current/users/${id}`, { method: "PATCH", body: { role: newRole } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["members"] }),
  });

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Settings" subtitle="Business details and team access" />

      <Card className="space-y-3 p-4">
        <h2 className="text-sm font-semibold text-slate-800">Business details</h2>
        <Field label="Legal name">
          <Input value={form.legalName} onChange={set("legalName")} disabled={!isAdmin} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Trade name">
            <Input value={form.tradeName} onChange={set("tradeName")} disabled={!isAdmin} />
          </Field>
          <Field label="GSTIN">
            <Input
              value={form.gstin}
              onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))}
              disabled={!isAdmin}
              maxLength={15}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Invoice prefix" hint="Applies to new invoices">
            <Input value={form.invoicePrefix} onChange={set("invoicePrefix")} disabled={!isAdmin} maxLength={6} />
          </Field>
          <Field label="Phone">
            <Input value={form.phone} onChange={set("phone")} disabled={!isAdmin} />
          </Field>
        </div>
        <Field label="Address">
          <Input value={form.addressLine} onChange={set("addressLine")} disabled={!isAdmin} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="City">
            <Input value={form.city} onChange={set("city")} disabled={!isAdmin} />
          </Field>
          <Field label="Pincode">
            <Input value={form.pincode} onChange={set("pincode")} disabled={!isAdmin} maxLength={6} />
          </Field>
        </div>
        <ErrorNote error={save.error} />
        {isAdmin && (
          <div className="flex justify-end">
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              {save.isPending ? "Saving…" : saved ? "Saved ✓" : "Save changes"}
            </Button>
          </div>
        )}
      </Card>

      <Card className="mt-4">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-800">Team</h2>
          {role === "OWNER" && (
            <Button variant="secondary" onClick={() => setAdding(true)}>
              Add member
            </Button>
          )}
        </div>
        <table className="w-full">
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Email</Th>
              <Th>Role</Th>
            </tr>
          </thead>
          <tbody>
            {(members ?? []).map((member) => (
              <tr key={member.id}>
                <Td className="font-medium">{member.user.name}</Td>
                <Td>{member.user.email}</Td>
                <Td>
                  {role === "OWNER" && member.role !== "OWNER" ? (
                    <Select
                      className="w-32"
                      value={member.role}
                      onChange={(e) => changeRole.mutate({ id: member.id, newRole: e.target.value })}
                    >
                      <option value="ADMIN">Admin</option>
                      <option value="BILLER">Biller</option>
                      <option value="VIEWER">Viewer</option>
                    </Select>
                  ) : (
                    member.role
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {adding && <AddMemberModal onClose={() => setAdding(false)} />}
    </div>
  );
}
