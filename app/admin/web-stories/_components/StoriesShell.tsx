"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import AdminLogoutButton from "@/app/admin/AdminLogoutButton";
import { adminFetch } from "@/lib/adminClient";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; message: string; issues: string[] };
type ApiFn = <T>(path: string, init?: { method?: string; body?: unknown }) => Promise<ApiResult<T>>;
const Ctx = createContext<{ api: ApiFn } | null>(null);

export function useStoriesApi() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStoriesApi must be used inside StoriesShell.");
  return v.api;
}

/** Admin API call with the HttpOnly session cookie (adminFetch redirects to /admin/login on 401). */
async function request<T>(path: string, init?: { method?: string; body?: unknown }): Promise<ApiResult<T>> {
  try {
    const response = await adminFetch(path, {
      method: init?.method ?? "GET", cache: "no-store",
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

export function StoriesShell({ children }: { children: ReactNode }) {
  const api = useCallback<ApiFn>((path, init) => request(path, init), []);
  const value = useMemo(() => ({ api }), [api]);
  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900">
      <header className="border-b border-neutral-200 bg-[#fff]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link href="/admin/web-stories" className="text-lg font-black text-emerald-900">IPOWEB <span className="text-neutral-400">/</span> Web Stories Admin</Link>
          <nav className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            <Link href="/admin" className="rounded-full px-3 py-1.5 text-neutral-600 hover:bg-neutral-100">IPO Admin</Link>
            <Link href="/admin/market-news" className="rounded-full px-3 py-1.5 text-neutral-600 hover:bg-neutral-100">Market News</Link>
            <AdminLogoutButton className="rounded-full border border-neutral-300 px-3 py-1.5 text-neutral-700 hover:bg-neutral-100 disabled:opacity-50" />
          </nav>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6"><Ctx.Provider value={value}>{children}</Ctx.Provider></div>
    </div>
  );
}
