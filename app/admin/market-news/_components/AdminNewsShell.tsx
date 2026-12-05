"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import AdminLogoutButton from "@/app/admin/AdminLogoutButton";
import { adminFetch } from "@/lib/adminClient";
import type { FieldIssue } from "@/lib/marketNews/schema";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; message: string; issues: FieldIssue[] };
type ApiFn = <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<ApiResult<T>>;

const AdminNewsContext = createContext<{ api: ApiFn } | null>(null);

export function useAdminNews() {
  const value = useContext(AdminNewsContext);
  if (!value) throw new Error("useAdminNews must be used inside AdminNewsShell.");
  return value;
}

/** Admin API call using the HttpOnly session cookie; a 401 redirects to /admin/login. */
async function request<T>(path: string, init?: { method?: string; body?: unknown }): Promise<ApiResult<T>> {
  try {
    const response = await adminFetch(path, {
      method: init?.method ?? "GET",
      cache: "no-store",
      headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    const data = response.headers.get("content-type")?.includes("json") ? await response.json() : null;
    if (response.ok) return { ok: true, data: data as T };
    return { ok: false, status: response.status, message: data?.message || `Request failed (HTTP ${response.status}).`, issues: Array.isArray(data?.issues) ? data.issues : [] };
  } catch {
    return { ok: false, status: 0, message: "Network error. Check your connection and try again.", issues: [] };
  }
}

export function AdminNewsShell({ children }: { children: ReactNode }) {
  const api = useCallback<ApiFn>((path, init) => request(path, init), []);
  const value = useMemo(() => ({ api }), [api]);

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900">
      <header className="border-b border-neutral-200 bg-[#fff]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link href="/admin/market-news" className="text-lg font-black text-emerald-900">IPOWEB <span className="text-neutral-400">/</span> Market News Admin</Link>
          <nav className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            <Link href="/admin" className="rounded-full px-3 py-1.5 text-neutral-600 hover:bg-neutral-100">IPO Admin</Link>
            <Link href="/market-news" target="_blank" className="rounded-full px-3 py-1.5 text-neutral-600 hover:bg-neutral-100">View site ↗</Link>
            <AdminLogoutButton className="rounded-full border border-neutral-300 px-3 py-1.5 text-neutral-700 hover:bg-neutral-100 disabled:opacity-50" />
          </nav>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <AdminNewsContext.Provider value={value}>{children}</AdminNewsContext.Provider>
      </div>
    </div>
  );
}
