"use client";

import { effectiveNewsSeo, SEO_TITLE_RANGE } from "@/lib/marketNews/seo";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { formatNewsDate } from "@/app/market-news/_components/format";
import { NEWS_CATEGORIES, newsCategoryName } from "@/lib/marketNews/categories";
import type { NewsStatus } from "@/lib/marketNews/schema";
import { useAdminNews } from "./_components/AdminNewsShell";

type Row = { id: string; slug: string; title: string; seoTitle?: string; category: string; status: NewsStatus; isFeatured: boolean; isBreaking: boolean; views: number; updatedAt: string; publishedAt: string | null; featuredImage: { url: string } };
type ListResponse = { items: Row[]; page: number; pages: number; total: number; stats: { total: number; published: number; draft: number; archived: number } };

const statusStyle: Record<NewsStatus, string> = {
  published: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  draft: "bg-amber-50 text-amber-800 ring-amber-200",
  archived: "bg-neutral-100 text-neutral-600 ring-neutral-200",
};
const control = "rounded-xl border border-neutral-300 bg-[#fff] px-3 py-2 text-sm outline-none focus:border-emerald-700";
const small = "rounded-full border border-neutral-300 px-3 py-1 text-xs font-bold text-neutral-700 hover:bg-neutral-100 disabled:opacity-50";

export default function MarketNewsAdminDashboard() {
  const { api } = useAdminNews();
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListResponse | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [confirmDelete, setConfirmDelete] = useState("");

  useEffect(() => { const t = setTimeout(() => { setQuery(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const [reload, setReload] = useState(0);
  const load = useCallback(() => setReload((n) => n + 1), []);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ page: String(page), ...(query ? { q: query } : {}), ...(status ? { status } : {}), ...(category ? { category } : {}) });
    api<ListResponse>(`/api/admin/market-news?${params}`).then((result) => {
      if (!active) return;
      if (result.ok) setData(result.data); else setMessage(result.message);
    });
    return () => { active = false; };
  }, [api, page, query, status, category, reload]);

  async function act(row: Row, action: string) {
    setBusy(row.id + action);
    setMessage("");
    const result = action === "delete"
      ? await api(`/api/admin/market-news/${row.id}?permanent=true`, { method: "DELETE" })
      : await api(`/api/admin/market-news/${row.id}`, { method: "PATCH", body: { action } });
    setBusy("");
    setConfirmDelete("");
    if (!result.ok) {
      setMessage(result.issues.length ? `${result.message} ${result.issues.map((i) => i.message).join(" ")}` : result.message);
      return;
    }
    load();
  }

  const stats = data?.stats;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black">Market News</h1>
          <p className="mt-1 text-sm text-neutral-600">Manual publishing only. Nothing is fetched or published automatically.</p>
        </div>
        <Link href="/admin/market-news/create" className="rounded-full bg-emerald-800 px-5 py-2.5 font-bold text-[#fff] hover:bg-emerald-900">+ Create News</Link>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {([["Total News", stats?.total, ""], ["Published", stats?.published, "published"], ["Drafts", stats?.draft, "draft"], ["Archived", stats?.archived, "archived"]] as const).map(([label, value, s]) => (
          <button key={label} type="button" onClick={() => { setStatus(s); setPage(1); }} className={`rounded-2xl border bg-[#fff] p-4 text-left shadow-sm transition hover:border-emerald-700 ${status === s ? "border-emerald-700 ring-2 ring-emerald-700/15" : "border-neutral-200"}`}>
            <p className="text-xs font-bold uppercase tracking-wide text-neutral-500">{label}</p>
            <p className="mt-1 text-3xl font-black text-neutral-900">{value ?? "–"}</p>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2 rounded-2xl border border-neutral-200 bg-[#fff] p-3 sm:flex-row">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search headline, summary or tag…" aria-label="Search news" className={`${control} flex-1`} />
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Filter by status" className={control}>
          <option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option><option value="archived">Archived</option>
        </select>
        <select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} aria-label="Filter by category" className={control}>
          <option value="">All categories</option>{NEWS_CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
        </select>
      </div>

      {message ? <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 ring-1 ring-rose-200">{message}</p> : null}

      <ul className="divide-y divide-neutral-200 overflow-hidden rounded-2xl border border-neutral-200 bg-[#fff]">
        {!data ? <li className="p-8 text-center text-neutral-500">Loading…</li> : data.items.length === 0 ? <li className="p-8 text-center text-neutral-500">No articles found.</li> : data.items.map((row) => (
          <li key={row.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
            <div className="flex min-w-0 flex-1 gap-3">
              <div className="aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-neutral-100">
                {/* eslint-disable-next-line @next/next/no-img-element -- small admin thumbnail */}
                {row.featuredImage.url ? <img src={row.featuredImage.url} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center text-[10px] font-bold text-rose-600">NO IMAGE</span>}
              </div>
              <div className="min-w-0">
                <Link href={`/admin/market-news/edit/${row.id}`} className="line-clamp-2 font-bold text-neutral-900 hover:text-emerald-800">{row.title}</Link>
                {(() => { const n = effectiveNewsSeo({ title: row.title, summary: "", content: "", seoTitle: row.seoTitle }).title.length; return n > SEO_TITLE_RANGE[1] ? <span title="The search title is longer than Google usually shows. Edit the article to shorten it; stored values are never changed automatically." className="mt-1 inline-block rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200">⚠ SEO title {n} chars</span> : null; })()}
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className={`rounded-full px-2 py-0.5 font-bold uppercase ring-1 ${statusStyle[row.status]}`}>{row.status}</span>
                  {row.isFeatured ? <span className="rounded-full bg-emerald-800 px-2 py-0.5 font-bold text-[#fff]">Featured</span> : null}
                  {row.isBreaking ? <span className="rounded-full bg-rose-600 px-2 py-0.5 font-bold text-[#fff]">Breaking</span> : null}
                  <span className="text-neutral-500">{row.category ? newsCategoryName(row.category) : "No category"} · {row.views} views · updated {formatNewsDate(row.updatedAt)}</span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 md:max-w-[340px] md:justify-end">
              <Link href={`/admin/market-news/edit/${row.id}`} className={small}>Edit</Link>
              {row.status === "published" ? <Link href={`/market-news/${row.slug}`} target="_blank" className={small}>View ↗</Link> : <Link href={`/admin/market-news/edit/${row.id}`} className={small}>Preview</Link>}
              {row.status === "published" ? <button type="button" disabled={!!busy} onClick={() => act(row, "unpublish")} className={small}>Unpublish</button>
                : row.status === "draft" ? <button type="button" disabled={!!busy} onClick={() => act(row, "publish")} className={`${small} border-emerald-700 text-emerald-800`}>Publish</button> : null}
              <button type="button" disabled={!!busy} onClick={() => act(row, row.isFeatured ? "unfeature" : "feature")} className={small}>{row.isFeatured ? "Unfeature" : "Feature"}</button>
              <button type="button" disabled={!!busy} onClick={() => act(row, row.isBreaking ? "unbreaking" : "breaking")} className={small}>{row.isBreaking ? "Not breaking" : "Breaking"}</button>
              {row.status === "archived" ? <button type="button" disabled={!!busy} onClick={() => act(row, "restore")} className={small}>Restore</button>
                : <button type="button" disabled={!!busy} onClick={() => act(row, "archive")} className={small}>Archive</button>}
              {confirmDelete === row.id ? (
                <span className="flex gap-1.5"><button type="button" disabled={!!busy} onClick={() => act(row, "delete")} className="rounded-full bg-rose-600 px-3 py-1 text-xs font-bold text-[#fff]">Confirm delete</button><button type="button" onClick={() => setConfirmDelete("")} className={small}>Cancel</button></span>
              ) : <button type="button" disabled={!!busy} onClick={() => setConfirmDelete(row.id)} className={`${small} text-rose-700`}>Delete</button>}
            </div>
          </li>
        ))}
      </ul>

      {data && data.pages > 1 ? (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={small}>← Previous</button>
          <span>Page {data.page} of {data.pages}</span>
          <button type="button" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)} className={small}>Next →</button>
        </div>
      ) : null}
    </div>
  );
}
