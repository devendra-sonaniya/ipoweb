"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { StorySummary } from "@/lib/webStoryStore/model";
import { MANUAL_CATEGORIES, NEWS_CATEGORIES, STORY_TYPE_LABELS, type StoryType } from "@/lib/webStoryStore/storyTypes";
import { useStoriesApi } from "./_components/StoriesShell";
import { thumbUrl } from "./_components/storyUpload";

type Counts = { total: number; published: number; drafts: number; unpublished: number; byType: Record<StoryType, number> };
type ListData = { counts: Counts; stories: StorySummary[]; filter: string; q: string; page: number; pages: number; total: number };
type IpoOption = { id: string; name: string; slug: string; type: string };
const FILTERS: [string, string][] = [["all", "All Stories"], ["IPO_AUTO", "IPO Auto"], ["MANUAL_IMAGE", "Manual Image"], ["NEWS", "News"], ["draft", "Draft"], ["published", "Published"], ["unpublished", "Unpublished"]];
const fmt = (iso: string | null) => (iso ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso)) : "—");
const btn = "rounded-lg border border-neutral-300 px-2.5 py-1 text-xs font-bold text-neutral-700 hover:bg-neutral-100 disabled:opacity-50";
const input = "w-full rounded-xl border border-neutral-300 bg-[#fff] px-3 py-2 text-sm";
const TYPE_BADGE: Record<StoryType, string> = { IPO_AUTO: "bg-sky-100 text-sky-900", MANUAL_IMAGE: "bg-violet-100 text-violet-900", NEWS: "bg-emerald-100 text-emerald-900" };

export default function WebStoriesDashboard() {
  const api = useStoriesApi();
  const router = useRouter();
  const [data, setData] = useState<ListData | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string; issues?: string[] } | null>(null);
  const [busy, setBusy] = useState("");
  const [ipos, setIpos] = useState<IpoOption[]>([]);
  const [ipoQuery, setIpoQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [manual, setManual] = useState({ title: "", category: MANUAL_CATEGORIES[0] as string });
  const [news, setNews] = useState({ title: "", category: NEWS_CATEGORIES[1] as string });

  const query = `/api/admin/web-stories?filter=${encodeURIComponent(filter)}&q=${encodeURIComponent(q)}&page=${page}`;
  const load = useCallback(async () => {
    const r = await api<ListData>(query);
    if (r.ok) setData(r.data); else setNotice({ ok: false, text: r.message });
  }, [api, query]);

  useEffect(() => {
    let active = true;
    api<ListData>(query).then((r) => { if (active) { if (r.ok) setData(r.data); else setNotice({ ok: false, text: r.message }); } });
    return () => { active = false; };
  }, [api, query]);
  useEffect(() => {
    let active = true;
    api<Array<{ id?: string; name?: string; slug?: string; type?: string }>>("/api/ipos").then((r) => {
      if (active && r.ok && Array.isArray(r.data)) setIpos(r.data.filter((i) => i.id && i.name && i.slug).map((i) => ({ id: i.id!, name: i.name!.trim(), slug: i.slug!, type: i.type ?? "" })));
    });
    return () => { active = false; };
  }, [api]);

  const matches = useMemo(() => {
    const term = ipoQuery.trim().toLowerCase();
    return term ? ipos.filter((i) => i.name.toLowerCase().includes(term)).slice(0, 8) : [];
  }, [ipos, ipoQuery]);

  async function act(s: StorySummary, action: "unpublish" | "duplicate" | "delete") {
    if (action === "delete" && !window.confirm(`Delete the draft "${s.name}" permanently? Its uploaded images stay in storage.`)) return;
    if (action === "unpublish" && !window.confirm(`Unpublish "${s.name}"? It will be removed from public pages and the sitemap at once.`)) return;
    setBusy(`${s.id}:${action}`); setNotice(null);
    const r = action === "delete" ? await api<{ message: string; id?: string }>(`/api/admin/web-stories/${s.id}`, { method: "DELETE" })
      : await api<{ message: string; id?: string }>(`/api/admin/web-stories/${s.id}/actions`, { method: "POST", body: { action } });
    setBusy("");
    setNotice(r.ok ? { ok: true, text: r.data.message } : { ok: false, text: r.message, issues: r.issues });
    if (r.ok && action === "duplicate" && r.data.id) router.push(`/admin/web-stories/${r.data.id}`);
    else await load();
  }

  async function create(body: Record<string, string>) {
    setBusy("create"); setNotice(null);
    const r = await api<{ id: string }>("/api/admin/web-stories", { method: "POST", body });
    setBusy("");
    if (r.ok) router.push(`/admin/web-stories/${r.data.id}`); else setNotice({ ok: false, text: r.message, issues: r.issues });
  }

  const c = data?.counts;
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-black">Web Stories</h1>
        <p className="mt-1 text-sm text-neutral-600">Three workflows: IPO Auto, Manual Image and News. Drafts and previews are never public. A story goes live only after the editorial quality check, your explicit approval and every technical check (including the official AMP validator).</p>
      </div>

      {notice ? (
        <div role="status" className={`rounded-xl px-4 py-3 text-sm font-semibold ring-1 ${notice.ok ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : "bg-rose-50 text-rose-800 ring-rose-200"}`}>
          {notice.text}
          {notice.issues?.length ? <ul className="mt-2 list-disc pl-5 font-normal">{notice.issues.map((i) => <li key={i}>{i}</li>)}</ul> : null}
        </div>
      ) : null}

      <section aria-label="Story counts" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[["Total", c?.total], ["Published", c?.published], ["Drafts", c?.drafts], ["Unpublished", c?.unpublished]].map(([label, n]) => (
          <div key={String(label)} className="rounded-2xl border border-neutral-200 bg-[#fff] p-4"><p className="text-sm font-bold text-neutral-500">{label}</p><p className="mt-1 text-2xl font-black">{n ?? "—"}</p></div>
        ))}
        <p className="col-span-2 text-xs text-neutral-500 sm:col-span-4">{c ? `IPO Auto ${c.byType.IPO_AUTO} · Manual Image ${c.byType.MANUAL_IMAGE} · News ${c.byType.NEWS}. ` : ""}Scheduled publishing is not available; publish when the story is ready.</p>
      </section>

      <section aria-labelledby="create-story" className="grid gap-4 lg:grid-cols-3">
        <h2 id="create-story" className="sr-only">Create a new story</h2>
        <div className="rounded-2xl border border-neutral-200 bg-[#fff] p-5">
          <h3 className="text-lg font-black">A · IPO Auto Story</h3>
          <p className="mt-1 text-xs text-neutral-600">Select an IPO. Its verified data fills six slides; missing values stay “To be announced”.</p>
          <input value={ipoQuery} onChange={(e) => setIpoQuery(e.target.value)} placeholder="Search IPO by name…" aria-label="Search IPO" className={`${input} mt-3`} />
          {matches.length ? (
            <ul className="mt-2 divide-y divide-neutral-100 rounded-xl border border-neutral-200">
              {matches.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span className="min-w-0"><span className="font-bold">{i.name}</span> <span className="text-xs text-neutral-500">{/SME/i.test(i.type) ? "SME" : "Mainboard"}</span></span>
                  <button type="button" disabled={busy === "create"} onClick={() => create({ type: "IPO_AUTO", ipoId: i.id })} className="shrink-0 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-black text-[#fff] disabled:opacity-50">Create</button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <form className="rounded-2xl border border-neutral-200 bg-[#fff] p-5" onSubmit={(e) => { e.preventDefault(); create({ type: "MANUAL_IMAGE", ...manual }); }}>
          <h3 className="text-lg font-black">B · Manual Image Story</h3>
          <p className="mt-1 text-xs text-neutral-600">Upload 1–20 images, one per slide. No IPO, article or slide text needed.</p>
          <input required minLength={5} maxLength={90} value={manual.title} onChange={(e) => setManual((m) => ({ ...m, title: e.target.value }))} placeholder="Story title" aria-label="Manual story title" className={`${input} mt-3`} />
          <select value={manual.category} onChange={(e) => setManual((m) => ({ ...m, category: e.target.value }))} aria-label="Manual story category" className={`${input} mt-2`}>{MANUAL_CATEGORIES.map((x) => <option key={x}>{x}</option>)}</select>
          <button type="submit" disabled={busy === "create"} className="mt-3 rounded-lg bg-violet-700 px-3 py-2 text-xs font-black text-[#fff] disabled:opacity-50">Create & upload images</button>
        </form>
        <form className="rounded-2xl border border-neutral-200 bg-[#fff] p-5" onSubmit={(e) => { e.preventDefault(); create({ type: "NEWS", ...news }); }}>
          <h3 className="text-lg font-black">C · News Story</h3>
          <p className="mt-1 text-xs text-neutral-600">Editorial slides with source attribution. No IPO or Market News record needed.</p>
          <input required minLength={5} maxLength={90} value={news.title} onChange={(e) => setNews((m) => ({ ...m, title: e.target.value }))} placeholder="News headline" aria-label="News headline" className={`${input} mt-3`} />
          <select value={news.category} onChange={(e) => setNews((m) => ({ ...m, category: e.target.value }))} aria-label="News category" className={`${input} mt-2`}>{NEWS_CATEGORIES.map((x) => <option key={x}>{x}</option>)}</select>
          <button type="submit" disabled={busy === "create"} className="mt-3 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-black text-[#fff] disabled:opacity-50">Create news story</button>
        </form>
      </section>

      <section aria-labelledby="all-stories">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="all-stories" className="text-lg font-black">Stories</h2>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setPage(1); setQ(search); }}>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, slug, category…" aria-label="Search stories" className="w-56 rounded-xl border border-neutral-300 bg-[#fff] px-3 py-1.5 text-sm" />
            <button type="submit" className={btn}>Search</button>
          </form>
        </div>
        <div role="tablist" aria-label="Filter stories" className="mt-3 flex flex-wrap gap-1.5">
          {FILTERS.map(([value, label]) => (
            <button key={value} role="tab" aria-selected={filter === value} type="button" onClick={() => { setFilter(value); setPage(1); }} className={`rounded-full px-3 py-1 text-xs font-black ${filter === value ? "bg-neutral-900 text-[#fff]" : "bg-[#fff] text-neutral-700 ring-1 ring-neutral-300"}`}>{label}</button>
          ))}
        </div>
        <div className="mt-3 overflow-x-auto rounded-2xl border border-neutral-200 bg-[#fff]">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500"><tr><th className="px-3 py-2">Cover</th><th className="px-3 py-2">Story</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Slides</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Created</th><th className="px-3 py-2">Published</th><th className="px-3 py-2">Modified</th><th className="px-3 py-2">Actions</th></tr></thead>
            <tbody className="divide-y divide-neutral-100">
              {(data?.stories ?? []).map((s) => (
                <tr key={s.id} className="align-top">
                  <td className="px-3 py-2">{s.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- Cloudinary thumbnail in the admin
                    <img src={thumbUrl(s.coverUrl, 72, 128)} alt="" className="h-16 w-9 rounded bg-neutral-100 object-cover" loading="lazy" />
                  ) : <span className="grid h-16 w-9 place-items-center rounded bg-neutral-100 text-[10px] text-neutral-400">—</span>}</td>
                  <td className="px-3 py-2"><p className="font-bold">{s.name}</p><p className="text-xs text-neutral-500">{s.categoryLabel} · /web-stories/{s.slug}</p></td>
                  <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-black ${TYPE_BADGE[s.storyType]}`}>{STORY_TYPE_LABELS[s.storyType]}</span></td>
                  <td className="px-3 py-2 text-xs">{s.slideCount}</td>
                  <td className="px-3 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-black ${s.status === "published" ? "bg-emerald-100 text-emerald-900" : s.wasPublished ? "bg-amber-100 text-amber-900" : "bg-neutral-100 text-neutral-700"}`}>{s.status === "published" ? "Published" : s.wasPublished ? "Unpublished" : "Draft"}</span>
                    {s.hasUnpublishedChanges ? <p className="mt-1 text-xs font-semibold text-amber-700">Unpublished changes</p> : null}
                    {s.lastValidation && !s.lastValidation.ok ? <p className="mt-1 text-xs font-semibold text-rose-700">Last publish attempt blocked</p> : null}
                  </td>
                  <td className="px-3 py-2 text-xs text-neutral-600">{fmt(s.createdAt)}</td>
                  <td className="px-3 py-2 text-xs text-neutral-600">{fmt(s.publishedAt)}</td>
                  <td className="px-3 py-2 text-xs text-neutral-600">{fmt(s.updatedAt)}</td>
                  <td className="px-3 py-2">
                    <div className="flex max-w-[260px] flex-wrap gap-1">
                      {s.status === "published" ? <a href={`/web-stories/${s.slug}`} target="_blank" rel="noopener" className={btn}>View</a> : null}
                      <Link href={`/admin/web-stories/${s.id}`} className={btn}>Edit</Link>
                      <a href={`/api/admin/web-stories/${s.id}/preview`} target="_blank" rel="noopener" className={btn}>Preview</a>
                      {s.status === "draft" || s.hasUnpublishedChanges ? <Link href={`/admin/web-stories/${s.id}#publish-${s.id}`} className={`${btn} border-emerald-700 text-emerald-800`}>Publish…</Link> : null}
                      {s.status === "published" ? <button type="button" disabled={Boolean(busy)} onClick={() => act(s, "unpublish")} className={btn}>Unpublish</button> : null}
                      <button type="button" disabled={Boolean(busy)} onClick={() => act(s, "duplicate")} className={btn}>Duplicate</button>
                      {s.status === "draft" && !s.wasPublished ? <button type="button" disabled={Boolean(busy)} onClick={() => act(s, "delete")} className={`${btn} text-rose-700`}>Delete draft</button> : null}
                    </div>
                  </td>
                </tr>
              ))}
              {data && !data.stories.length ? <tr><td colSpan={9} className="px-4 py-8 text-center text-neutral-500">{data.counts.total ? "No stories match this filter." : "No stories yet. Create one above."}</td></tr> : null}
            </tbody>
          </table>
        </div>
        {data && data.pages > 1 ? (
          <nav aria-label="Story pages" className="mt-3 flex items-center justify-between text-sm">
            <button type="button" className={btn} disabled={data.page <= 1} onClick={() => setPage(data.page - 1)}>← Previous</button>
            <span className="text-neutral-600">Page {data.page} of {data.pages} · {data.total} stories</span>
            <button type="button" className={btn} disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)}>Next →</button>
          </nav>
        ) : null}
      </section>
    </div>
  );
}
