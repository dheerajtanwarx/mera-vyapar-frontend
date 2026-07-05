"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  FileText,
  LayoutDashboard,
  LogOut,
  Package,
  ScanBarcode,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { api, tokenStore } from "@/lib/api";
import type { Me, Role } from "@/lib/types";
import { clsx } from "clsx";

interface SessionCtx {
  me: Me;
  role: Role;
  companyId: string;
  canWrite: boolean; // BILLER+
  isAdmin: boolean; // ADMIN+
}

const Ctx = createContext<SessionCtx | null>(null);
export const useSession = () => {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useSession outside AppShell");
  return ctx;
};

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/pos", label: "POS", icon: ScanBarcode },
  { href: "/invoices", label: "Sales", icon: FileText },
  { href: "/purchases", label: "Purchases", icon: ShoppingCart },
  { href: "/payments", label: "Payments", icon: Wallet },
  { href: "/parties", label: "Parties", icon: Users },
  { href: "/items", label: "Items", icon: Package },
  { href: "/activity", label: "Activity", icon: Activity },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [booted, setBooted] = useState(false);

  const { data: me, isError } = useQuery({
    queryKey: ["me"],
    queryFn: () => api<Me>("/auth/me"),
    enabled: booted,
  });

  useEffect(() => {
    if (!tokenStore.access) {
      router.replace("/login");
      return;
    }
    setCompanyId(tokenStore.companyId);
    setBooted(true);
  }, [router]);

  useEffect(() => {
    if (!me) return;
    if (me.memberships.length === 0) {
      router.replace("/setup");
      return;
    }
    if (!companyId || !me.memberships.some((m) => m.company.id === companyId)) {
      const first = me.memberships[0].company.id;
      tokenStore.setCompany(first);
      setCompanyId(first);
    }
  }, [me, companyId, router]);

  if (!booted || !me || !companyId) {
    if (isError) {
      tokenStore.clear();
      router.replace("/login");
    }
    return (
      <div className="flex h-screen items-center justify-center text-sm text-slate-400">
        Loading…
      </div>
    );
  }

  const membership = me.memberships.find((m) => m.company.id === companyId);
  if (!membership) return null;
  const role = membership.role;

  const session: SessionCtx = {
    me,
    role,
    companyId,
    canWrite: role !== "VIEWER",
    isAdmin: role === "ADMIN" || role === "OWNER",
  };

  return (
    <Ctx.Provider value={session}>
      <div className="flex min-h-screen">
        <aside className="no-print fixed inset-y-0 left-0 z-40 flex w-56 flex-col border-r border-slate-200 bg-white">
          <div className="flex items-center gap-2 px-4 py-4">
            <ShieldCheck className="text-brand-700" size={22} />
            <span className="text-base font-bold tracking-tight text-slate-900">
              Mera<span className="text-brand-700">Vyapar</span>
            </span>
          </div>

          <div className="px-3 pb-3">
            <select
              value={companyId}
              onChange={(e) => {
                tokenStore.setCompany(e.target.value);
                setCompanyId(e.target.value);
                window.location.reload();
              }}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-medium text-slate-700"
            >
              {me.memberships.map((m) => (
                <option key={m.company.id} value={m.company.id}>
                  {m.company.tradeName || m.company.legalName}
                </option>
              ))}
            </select>
          </div>

          <nav className="flex-1 space-y-0.5 px-2">
            {NAV.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(href + "/");
              return (
                <Link
                  key={href}
                  href={href}
                  className={clsx(
                    "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium",
                    active
                      ? "bg-brand-50 text-brand-800"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  )}
                >
                  <Icon size={17} />
                  {label}
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-slate-100 px-4 py-3">
            <p className="truncate text-xs font-medium text-slate-700">{me.name}</p>
            <p className="text-[11px] text-slate-400">{role}</p>
            <button
              onClick={() => {
                tokenStore.clear();
                router.replace("/login");
              }}
              className="mt-2 flex items-center gap-1.5 text-xs text-slate-500 hover:text-red-600"
            >
              <LogOut size={13} /> Sign out
            </button>
          </div>
        </aside>

        <main className="ml-56 flex-1 px-6 py-6">{children}</main>
      </div>
    </Ctx.Provider>
  );
}
