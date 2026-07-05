"use client";

import { useQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, tokenStore } from "@/lib/api";
import { Button, ErrorNote, Field, Input, Select } from "@/components/ui";

export default function SetupPage() {
  const router = useRouter();
  const { data: states } = useQuery({
    queryKey: ["states"],
    queryFn: () => api<Record<string, string>>("/states"),
  });

  const [form, setForm] = useState({
    legalName: "",
    tradeName: "",
    gstin: "",
    stateCode: "24",
    invoicePrefix: "INV",
    addressLine: "",
    city: "",
    phone: "",
  });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const company = await api<{ id: string }>("/companies", {
        method: "POST",
        body: {
          ...form,
          tradeName: form.tradeName || undefined,
          gstin: form.gstin || undefined,
          addressLine: form.addressLine || undefined,
          city: form.city || undefined,
          phone: form.phone || undefined,
        },
      });
      tokenStore.setCompany(company.id);
      router.replace("/dashboard");
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-lg">
        <div className="mb-6 flex items-center justify-center gap-2">
          <ShieldCheck className="text-brand-700" size={28} />
          <span className="text-xl font-bold tracking-tight text-slate-900">
            Mera<span className="text-brand-700">Vyapar</span>
          </span>
        </div>
        <form onSubmit={submit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <h1 className="text-base font-semibold text-slate-800">Set up your business</h1>
            <p className="mt-1 text-xs text-slate-500">
              These details appear on your GST invoices. You can edit them later in Settings.
            </p>
          </div>
          <Field label="Legal name (as per GST registration)">
            <Input value={form.legalName} onChange={set("legalName")} required autoFocus />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Trade name (optional)">
              <Input value={form.tradeName} onChange={set("tradeName")} />
            </Field>
            <Field label="GSTIN (optional)">
              <Input
                value={form.gstin}
                onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))}
                placeholder="24ABCDE1234F1Z5"
                maxLength={15}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="State">
              <Select value={form.stateCode} onChange={set("stateCode")}>
                {states &&
                  Object.entries(states).map(([code, name]) => (
                    <option key={code} value={code}>
                      {name}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Invoice prefix" hint='Numbers look like "INV/26-27/0001"'>
              <Input value={form.invoicePrefix} onChange={set("invoicePrefix")} maxLength={6} required />
            </Field>
          </div>
          <Field label="Address (optional)">
            <Input value={form.addressLine} onChange={set("addressLine")} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="City (optional)">
              <Input value={form.city} onChange={set("city")} />
            </Field>
            <Field label="Phone (optional)">
              <Input value={form.phone} onChange={set("phone")} />
            </Field>
          </div>
          <ErrorNote error={error} />
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Creating…" : "Create business"}
          </Button>
        </form>
      </div>
    </div>
  );
}
