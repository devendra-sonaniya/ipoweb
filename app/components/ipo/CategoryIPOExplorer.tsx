"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { formatMultiple } from "@/lib/subscriptionView";
import {
  filterMainboard, mainboardArchive, mainboardInsights, sortMainboard, statusCounts,
  type MainboardFilters, type MainboardRow, type MainboardSort, type MainboardStatusFilter,
} from "@/lib/mainboardView";

const PAGE_SIZE = 20;
/** Adds ₹ to a bare amount such as "14,245" (display only; the stored text is unchanged). */
const inrText = (v: string) => (/^\d[\d,]*(?:\.\d+)?$/.test(v.trim()) ? `₹${v.trim()}` : v);
const pct = (n: number | null) => (n === null ? "--" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(2)}%`);
const crore = (n: number | null) => (n === null ? "--" : `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })} Cr`);
const STATUS_STYLE: Record<MainboardRow["status"], string> = {
  OPEN: "border-green-500/40 bg-green-500/10 text-green-400",
  UPCOMING: "border-blue-500/40 bg-blue-500/10 text-blue-300",
  CLOSED: "border-slate-600 bg-slate-800 text-slate-300",
  LISTED: "border-sky-500/30 bg-sky-500/10 text-sky-400",
};
const TABS: [MainboardStatusFilter, string][] = [["ALL", "All"], ["OPEN", "Open"], ["CLOSE_TODAY", "Close Today"], ["UPCOMING", "Upcoming"], ["LISTED", "Listed"], ["CLOSED", "Closed"]];

function Gain({ gain }: { gain: number | null }) {
  if (gain === null) return <span className="text-slate-500">--</span>;
  const up = gain > 0, down = gain < 0;
  return <span className={`font-black tabular-nums ${up ? "text-green-400" : down ? "text-red-400" : "text-slate-300"}`}>{up ? "▲ " : down ? "▼ " : ""}{pct(gain)}<span className="sr-only">{up ? " gain" : down ? " loss" : ""}</span></span>;
}

function Card({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "up" | "down" }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-300">{label}</p>
      <p className={`mt-1 text-2xl font-black tabular-nums ${tone === "up" ? "text-green-400" : tone === "down" ? "text-red-400" : "text-white"}`}>{value}</p>
      {hint ? <p className="mt-0.5 truncate text-[11px] text-slate-400">{hint}</p> : null}
    </div>
  );
}

export type CategoryLabel = "Mainboard" | "SME" | "Upcoming";
const TYPE_TABS: ["ALL" | "MAINBOARD" | "SME", string][] = [["ALL", "All"], ["MAINBOARD", "Mainboard"], ["SME", "SME"]];

/**
 * Shared Mainboard / SME / Upcoming IPO explorer: summary, tabs, table, insights and year archive.
 * `upcoming` (Upcoming IPOs page): type tabs instead of status tabs, a Type column, no subscription /
 * listing-gain columns (never available before an IPO opens), soonest opening first.
 */
export default function CategoryIPOExplorer({ rows, initial, label, archiveHref, showMinimumInvestment = false, upcoming = false, beforeTable, sidebar }: {
  rows: MainboardRow[]; initial: MainboardFilters; label: CategoryLabel; archiveHref: string; showMinimumInvestment?: boolean; upcoming?: boolean;
  /** Rendered above the filters/table in the main column. */
  beforeTable?: ReactNode;
  /** Replaces the insights/archive sidebar. */
  sidebar?: ReactNode;
}) {
  const [filters, setFilters] = useState(initial);
  const [sort, setSort] = useState<MainboardSort>(upcoming ? "OLDEST" : "STATUS");
  const [page, setPage] = useState(1);

  const counts = useMemo(() => statusCounts(filterMainboard(rows, { ...filters, status: "ALL", query: "" })), [rows, filters]);
  const all = useMemo(() => statusCounts(rows), [rows]);
  const allInsights = useMemo(() => mainboardInsights(rows), [rows]);
  const yearRows = useMemo(() => filterMainboard(rows, { status: "ALL", year: filters.year, query: "" }), [rows, filters.year]);
  const insights = useMemo(() => mainboardInsights(yearRows), [yearRows]);
  const archive = useMemo(() => mainboardArchive(rows), [rows]);
  const visible = useMemo(() => sortMainboard(filterMainboard(rows, filters), sort), [rows, filters, sort]);
  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const pageRows = visible.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const update = (patch: Partial<MainboardFilters>) => { setFilters((f) => ({ ...f, ...patch })); setPage(1); };
  const filtered = filters.status !== "ALL" || filters.year !== "ALL" || filters.query.trim() !== "" || (filters.type ?? "ALL") !== "ALL";
  const typeCounts = useMemo(() => {
    const base = filterMainboard(rows, { ...filters, type: "ALL", query: "" });
    return { ALL: base.length, MAINBOARD: base.filter((r) => r.category === "MAINBOARD").length, SME: base.filter((r) => r.category === "SME").length };
  }, [rows, filters]);
  const nextOpening = useMemo(() => [...rows].filter((r) => r.openISO).sort((a, b) => a.openISO!.localeCompare(b.openISO!))[0] ?? null, [rows]);
  const clear = () => update({ status: "ALL", year: "ALL", query: "", type: "ALL" });
  const yearLabel = filters.year === "ALL" ? "All years" : String(filters.year);

  useEffect(() => {
    const p = new URLSearchParams();
    if (filters.status !== "ALL") p.set("status", filters.status);
    if (filters.type && filters.type !== "ALL") p.set("type", filters.type);
    if (filters.year !== "ALL") p.set("year", String(filters.year));
    if (filters.query.trim()) p.set("q", filters.query.trim());
    const next = `${window.location.pathname}${p.size ? `?${p}` : ""}`;
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, "", next);
  }, [filters]);

  return (
    <>
      <section aria-label={`${label} IPO summary`} className="ipoweb-navy bg-[#0b1736]">
        <div className="mx-auto grid max-w-[1500px] grid-cols-2 gap-3 px-5 pb-8 max-md:px-3 sm:grid-cols-3 xl:grid-cols-6">
          {upcoming ? (
            <>
              <Card label="Total Upcoming IPOs" value={String(all.ALL)} />
              <Card label="Mainboard" value={String(rows.filter((r) => r.category === "MAINBOARD").length)} />
              <Card label="SME" value={String(rows.filter((r) => r.category === "SME").length)} />
              <Card label="Opening Next" value={nextOpening ? nextOpening.openDate : "--"} hint={nextOpening ? nextOpening.name : "No dated upcoming IPO"} />
            </>
          ) : (<>
          <Card label={`Total ${label} IPOs`} value={String(all.ALL)} />
          <Card label="Open Now" value={String(all.OPEN)} hint={all.CLOSE_TODAY ? `${all.CLOSE_TODAY} closing today` : undefined} />
          <Card label="Upcoming" value={String(all.UPCOMING)} />
          <Card label="Listed" value={String(all.LISTED)} />
          <Card label="Closed" value={String(all.CLOSED)} hint="Awaiting listing" />
          {allInsights.averageGain === null
            ? <Card label="Average Listing Gain" value="--" hint="No recorded listing prices" />
            : <Card label="Average Listing Gain" value={pct(allInsights.averageGain)} tone={allInsights.averageGain >= 0 ? "up" : "down"} hint={`${allInsights.gainCount} listed IPOs with a listing price`} />}
          </>)}
        </div>
      </section>

      <div className="mx-auto grid max-w-[1500px] gap-6 px-5 py-8 max-md:px-3 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start">
        <section aria-labelledby="category-table" className="min-w-0">
          {beforeTable}
          <h2 id="category-table" className="sr-only">{label} IPO list</h2>
          <div className="rounded-xl border border-slate-700/60 bg-slate-900 p-3 shadow-sm">
            {upcoming ? (
            <div role="group" aria-label="Filter by IPO type" className="flex flex-wrap gap-1">
              {TYPE_TABS.map(([value, tabLabel]) => (
                <button key={value} type="button" aria-pressed={(filters.type ?? "ALL") === value} onClick={() => update({ type: value })}
                  className={`rounded-lg px-3 py-1.5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-400 ${(filters.type ?? "ALL") === value ? "bg-green-500 text-slate-950" : "text-slate-300 hover:bg-slate-800"}`}>
                  {tabLabel} <span className="tabular-nums opacity-70">({typeCounts[value]})</span>
                </button>
              ))}
            </div>
            ) : (
            <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1">
              {TABS.map(([value, label]) => (
                <button key={value} type="button" aria-pressed={filters.status === value} onClick={() => update({ status: value })}
                  className={`rounded-lg px-3 py-1.5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-400 ${filters.status === value ? "bg-green-500 text-slate-950" : "text-slate-300 hover:bg-slate-800"}`}>
                  {label} <span className="tabular-nums opacity-70">({counts[value]})</span>
                </button>
              ))}
            </div>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="min-w-[12rem] flex-1">
                <span className="sr-only">Search company</span>
                <input type="search" value={filters.query} onChange={(e) => update({ query: e.target.value })} placeholder="Search company…" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-green-500 focus:outline-none" />
              </label>
              {upcoming ? null : (<>
              <label className="flex items-center gap-2 text-sm font-bold text-slate-300">Year
                <select value={String(filters.year)} onChange={(e) => update({ year: e.target.value === "ALL" ? "ALL" : Number(e.target.value) })} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-green-500 focus:outline-none">
                  <option value="ALL">All years</option>
                  {archive.years.map(({ year }) => <option key={year} value={year}>{year}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm font-bold text-slate-300">Sort
                <select value={sort} onChange={(e) => { setSort(e.target.value as MainboardSort); setPage(1); }} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-green-500 focus:outline-none">
                  <option value="STATUS">Open &amp; upcoming first</option>
                  <option value="NEWEST">Newest first</option>
                  <option value="OLDEST">Oldest first</option>
                  <option value="SUBSCRIPTION">Highest subscription</option>
                  <option value="GAIN">Highest listing gain</option>
                </select>
              </label>
              </>)}
              {filtered && <button type="button" onClick={clear} className="text-sm font-bold text-green-400 hover:underline">Clear filters</button>}
            </div>
          </div>

          <p className="mt-3 text-sm text-slate-400" aria-live="polite">{visible.length} {label} IPO{visible.length === 1 ? "" : "s"}</p>

          {visible.length === 0 ? (
            <div className="mt-3 rounded-xl border border-slate-700/60 bg-slate-900 p-10 text-center shadow-sm">
              <p className="font-bold">No {label} IPOs match these filters.</p>
              <button type="button" onClick={clear} className="mt-3 text-sm font-bold text-green-400 hover:underline">Clear filters</button>
            </div>
          ) : (
            <div className="mobile-table-shell mt-3 overflow-hidden rounded-xl border border-slate-700/60 bg-slate-900 shadow-sm">
              <p className="border-b border-slate-800 px-4 py-2 text-xs font-bold text-slate-400 lg:hidden" aria-hidden="true">Swipe horizontally to view all columns →</p>
              <div className="mobile-table-scroll overflow-x-auto">
                {upcoming ? <UpcomingTable rows={pageRows} /> : (
                <table className="w-full min-w-[1080px] border-collapse text-sm">
                  <caption className="sr-only">{label} IPOs with issue size, price band, lot size, subscription, dates and listing gain</caption>
                  <thead className="bg-slate-950">
                    <tr className="text-left text-[11px] font-black uppercase tracking-wide text-slate-400">
                      <th scope="col" className="px-4 py-3 max-lg:sticky max-lg:left-0 max-lg:z-20 max-lg:bg-slate-950">Company</th>
                      <th scope="col" className="px-3 py-3">Issue Size</th>
                      <th scope="col" className="px-3 py-3">Price Band</th>
                      <th scope="col" className="px-3 py-3">{showMinimumInvestment ? "Lot Size / Min. Investment" : "Lot Size"}</th>
                      <th scope="col" className="px-3 py-3 text-right">Subscription</th>
                      <th scope="col" className="px-3 py-3">Status</th>
                      <th scope="col" className="px-3 py-3">Open</th>
                      <th scope="col" className="px-3 py-3">Close</th>
                      <th scope="col" className="px-3 py-3">Listing</th>
                      <th scope="col" className="px-3 py-3 text-right">Listing Gain</th>
                      <th scope="col" className="px-3 py-3"><span className="sr-only">Action</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((r) => (
                      <tr key={r.slug} className="border-t border-slate-700/60 hover:bg-slate-800/50">
                        <th scope="row" className="px-4 py-3 text-left font-bold max-lg:sticky max-lg:left-0 max-lg:z-10 max-lg:max-w-[180px] max-lg:bg-slate-900">
                          <Link href={`/ipo/${r.slug}`} className="text-white hover:text-green-400 hover:underline">{r.name}</Link>
                        </th>
                        <td className="max-w-[180px] px-3 py-3 text-slate-300"><span className="line-clamp-2">{r.issueSize ?? "--"}</span></td>
                        <td className="whitespace-nowrap px-3 py-3 tabular-nums">{r.priceBand ?? "--"}</td>
                        <td className="whitespace-nowrap px-3 py-3 tabular-nums">{r.lotSize ?? "--"}{showMinimumInvestment ? <span className="block text-[11px] text-slate-400">{r.minimumInvestment ? `Min. ${inrText(r.minimumInvestment)}` : "Min. investment: --"}</span> : null}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                          {r.subscription === null ? <span className="text-slate-500">{r.status === "UPCOMING" ? "Not open yet" : "--"}</span> : <span className={`font-black ${r.subscription >= 1 ? "text-green-400" : "text-yellow-400"}`}>{formatMultiple(r.subscription)}</span>}
                          {r.nseOnly && r.subscription !== null ? <span className="block text-[10px] text-slate-400">NSE only</span> : null}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-black ${STATUS_STYLE[r.status]}`}>{r.status}</span>
                          {r.closesToday ? <span className="mt-1 block text-[10px] font-bold text-yellow-400">Closes today</span> : null}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 tabular-nums">{r.openDate}</td>
                        <td className="whitespace-nowrap px-3 py-3 tabular-nums">{r.closeDate}</td>
                        <td className="whitespace-nowrap px-3 py-3 tabular-nums">{r.listingDate}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-right"><Gain gain={r.gain} /></td>
                        <td className="px-3 py-3"><Link href={`/ipo/${r.slug}`} className="inline-flex min-h-9 items-center whitespace-nowrap rounded-lg border border-green-500/50 px-3 text-xs font-black text-green-400 hover:bg-green-500/10">View IPO<span className="sr-only">: {r.name}</span></Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                )}
              </div>
            </div>
          )}

          {pages > 1 && (
            <nav aria-label={`${label} IPO pages`} className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
              <p className="text-slate-400">Showing {(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, visible.length)} of {visible.length}</p>
              <div className="flex gap-2">
                <button type="button" disabled={current === 1} onClick={() => setPage(current - 1)} className="min-h-9 rounded-lg border border-slate-700 px-3 font-bold hover:border-green-500 disabled:opacity-40">← Previous</button>
                <span className="px-2 py-1.5 font-bold tabular-nums" aria-current="page">{current} / {pages}</span>
                <button type="button" disabled={current === pages} onClick={() => setPage(current + 1)} className="min-h-9 rounded-lg border border-slate-700 px-3 font-bold hover:border-green-500 disabled:opacity-40">Next →</button>
              </div>
            </nav>
          )}
        </section>

        {sidebar ? <aside aria-label="Coming Soon and related information" className="min-w-0 space-y-4">{sidebar}</aside> : (
        <aside aria-label={`${label} IPO insights and archive`} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <section aria-labelledby="mb-insights" className="rounded-xl border border-slate-700/60 bg-slate-900 p-4 shadow-sm">
            <h2 id="mb-insights" className="text-sm font-black uppercase tracking-wide">{label} IPO Insights · {yearLabel}</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-slate-400">Total IPOs</dt><dd className="font-black tabular-nums">{insights.total}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-400">Total issue size</dt><dd className="text-right font-black tabular-nums">{crore(insights.issueSizeCr)}{insights.issueSizeCr !== null && insights.issueSizeCount < insights.total ? <span className="block text-[10px] font-normal text-slate-500">{insights.issueSizeCount} of {insights.total} with a ₹ Cr size</span> : null}</dd></div>
              {upcoming ? (<>
              <div className="flex justify-between gap-3"><dt className="text-slate-400">Mainboard</dt><dd className="font-black tabular-nums text-sky-400">{yearRows.filter((r) => r.category === "MAINBOARD").length}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-400">SME</dt><dd className="font-black tabular-nums text-yellow-400">{yearRows.filter((r) => r.category === "SME").length}</dd></div>
              </>) : (<>
              <div className="flex justify-between gap-3"><dt className="text-slate-400">Average subscription</dt><dd className="text-right font-black tabular-nums">{formatMultiple(insights.averageSubscription) ?? "--"}{insights.subscriptionCount ? <span className="block text-[10px] font-normal text-slate-500">{insights.subscriptionCount} closed/listed IPOs</span> : null}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-400">Average listing gain</dt><dd className="text-right"><Gain gain={insights.averageGain} />{insights.gainCount ? <span className="block text-[10px] text-slate-500">{insights.gainCount} listed IPOs</span> : null}</dd></div>
              {insights.best && <div className="flex justify-between gap-3"><dt className="min-w-0 text-slate-400">Best listing<Link href={`/ipo/${insights.best.slug}`} className="block truncate text-xs text-slate-300 hover:text-green-400">{insights.best.name}</Link></dt><dd><Gain gain={insights.best.gain} /></dd></div>}
              {insights.worst && <div className="flex justify-between gap-3"><dt className="min-w-0 text-slate-400">Worst listing<Link href={`/ipo/${insights.worst.slug}`} className="block truncate text-xs text-slate-300 hover:text-green-400">{insights.worst.name}</Link></dt><dd><Gain gain={insights.worst.gain} /></dd></div>}
              </>)}
            </dl>
          </section>
          <nav aria-labelledby="mb-archive" className="rounded-xl border border-slate-700/60 bg-slate-900 p-4 shadow-sm">
            <h2 id="mb-archive" className="text-sm font-black uppercase tracking-wide">{label} IPO Archive</h2>
            <ul className="mt-2 divide-y divide-slate-800 text-sm">
              {archive.years.map(({ year, count }) => (
                <li key={year}><button type="button" aria-pressed={filters.year === year} onClick={() => update({ year })} className={`flex w-full justify-between py-2 font-bold hover:text-green-400 ${filters.year === year ? "text-green-400" : ""}`}><span>{year} {label} IPOs</span><span className="tabular-nums text-slate-400">{count}</span></button></li>
              ))}
              {archive.undated > 0 && <li className="flex justify-between py-2 text-slate-400"><span>Year not recorded</span><span className="tabular-nums">{archive.undated}</span></li>}
            </ul>
            <Link href={archiveHref} className="mt-3 block text-sm font-bold text-green-400 hover:underline">Listed IPOs archive →</Link>
          </nav>
        </aside>
        )}
      </div>
    </>
  );
}

/** Upcoming IPO table: IPO name, type, open, close, price band, issue size, GMP, status. */
function UpcomingTable({ rows }: { rows: MainboardRow[] }) {
  return (
    <table className="w-full min-w-[900px] border-collapse text-sm">
      <caption className="sr-only">Upcoming IPOs with officially announced open and close dates</caption>
      <thead className="bg-slate-950">
        <tr className="text-left text-[11px] font-black uppercase tracking-wide text-slate-400">
          <th scope="col" className="px-4 py-3 max-lg:sticky max-lg:left-0 max-lg:z-20 max-lg:bg-slate-950">IPO Name</th>
          <th scope="col" className="px-3 py-3">Type</th>
          <th scope="col" className="px-3 py-3">Open</th>
          <th scope="col" className="px-3 py-3">Close</th>
          <th scope="col" className="px-3 py-3">Price Band</th>
          <th scope="col" className="px-3 py-3">Issue Size</th>
          <th scope="col" className="px-3 py-3 text-right">GMP</th>
          <th scope="col" className="px-3 py-3">Status</th>
          <th scope="col" className="px-3 py-3"><span className="sr-only">Action</span></th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.slug} className="border-t border-slate-700/60 hover:bg-slate-800/50">
            <th scope="row" className="px-4 py-3 text-left font-bold max-lg:sticky max-lg:left-0 max-lg:z-10 max-lg:max-w-[180px] max-lg:bg-slate-900">
              <Link href={`/ipo/${r.slug}`} className="text-white hover:text-green-400 hover:underline">{r.name}</Link>
            </th>
            <td className="px-3 py-3"><span className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-black ${r.category === "MAINBOARD" ? "border-sky-500/30 bg-sky-500/10 text-sky-400" : r.category === "SME" ? "border-yellow-500/30 bg-yellow-500/10 text-yellow-400" : "border-slate-600 text-slate-300"}`}>{r.typeLabel}</span></td>
            <td className="whitespace-nowrap px-3 py-3 tabular-nums">{r.openDate}</td>
            <td className="whitespace-nowrap px-3 py-3 tabular-nums">{r.closeDate}</td>
            <td className="whitespace-nowrap px-3 py-3 tabular-nums">{r.priceBand ?? "Not Announced"}</td>
            <td className="max-w-[180px] px-3 py-3 text-slate-300"><span className="line-clamp-2">{r.issueSize ?? "—"}</span></td>
            <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
              {r.gmp === null ? <span className="text-slate-500">—</span> : (
                <span className={`font-black ${r.gmp > 0 ? "text-green-400" : r.gmp < 0 ? "text-red-400" : "text-slate-300"}`}>
                  {r.gmp < 0 ? "−" : ""}₹{Math.abs(r.gmp).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                  {r.gmpPercent !== null ? <span className="ml-1 text-[11px] font-bold">({r.gmpPercent > 0 ? "+" : r.gmpPercent < 0 ? "−" : ""}{Math.abs(r.gmpPercent).toFixed(2)}%)</span> : null}
                </span>
              )}
            </td>
            <td className="whitespace-nowrap px-3 py-3"><span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-black ${STATUS_STYLE[r.status]}`}>{r.status}</span></td>
            <td className="px-3 py-3"><Link href={`/ipo/${r.slug}`} className="inline-flex min-h-9 items-center whitespace-nowrap rounded-lg border border-green-500/50 px-3 text-xs font-black text-green-400 hover:bg-green-500/10">View IPO<span className="sr-only">: {r.name}</span></Link></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
