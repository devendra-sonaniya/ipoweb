"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { filterListed, summarizeListed, yearArchive, type ListedFilters, type ListedIPORow } from "@/lib/listedIPOs";

const PAGE_SIZE = 20;
const inr = (n: number | null) => (n === null ? "--" : `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`);
const pct = (n: number | null) => (n === null ? "--" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(2)}%`);
const dateLabel = (r: ListedIPORow) =>
  r.listingDate
    ? new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${r.listingDate}T00:00:00Z`))
    : r.listingDateText || "--";

function GainBadge({ gain }: { gain: number | null }) {
  if (gain === null) return <span className="text-slate-400">--</span>;
  const up = gain > 0;
  const down = gain < 0;
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sm font-black tabular-nums ${up ? "bg-green-500/10 text-green-400" : down ? "bg-red-500/10 text-red-400" : "text-slate-300"}`}>
      {up ? <span aria-hidden="true">▲</span> : down ? <span aria-hidden="true">▼</span> : null}
      {pct(gain)}
      <span className="sr-only">{up ? "gain" : down ? "loss" : "flat"}</span>
    </span>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "up" | "down" }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-300">{label}</p>
      <p className={`mt-1 text-2xl font-black tabular-nums ${tone === "up" ? "text-green-400" : tone === "down" ? "text-red-400" : "text-white"}`}>{value}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-slate-400">{hint}</p> : null}
    </div>
  );
}

export default function ListedIPOExplorer({ rows, todayISO, initial }: { rows: ListedIPORow[]; todayISO: string; initial: ListedFilters }) {
  const [filters, setFilters] = useState<ListedFilters>(initial);
  const [sortDesc, setSortDesc] = useState(true);
  const [page, setPage] = useState(1);

  const archive = useMemo(() => yearArchive(rows), [rows]);
  // Summary/sidebar follow type + year; search and pagination only narrow the table.
  const scoped = useMemo(() => filterListed(rows, { ...filters, query: "" }, todayISO), [rows, filters, todayISO]);
  const summary = useMemo(() => summarizeListed(scoped), [scoped]);
  const visible = useMemo(() => {
    const list = filterListed(rows, filters, todayISO);
    return sortDesc ? list : [...list].reverse();
  }, [rows, filters, todayISO, sortDesc]);
  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const pageRows = visible.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  // Keep filters shareable in the URL without a reload (also accepts the old ?type=&date= links).
  useEffect(() => {
    const params = new URLSearchParams();
    if (filters.type !== "ALL") params.set("type", filters.type);
    if (filters.year === "TODAY") params.set("date", "today");
    else if (filters.year !== "ALL") params.set("year", String(filters.year));
    if (filters.query.trim()) params.set("q", filters.query.trim());
    const next = `${window.location.pathname}${params.size ? `?${params}` : ""}`;
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, "", next);
  }, [filters]);

  const update = (patch: Partial<ListedFilters>) => { setFilters((f) => ({ ...f, ...patch })); setPage(1); };
  const yearLabel = filters.year === "ALL" ? "All years" : filters.year === "TODAY" ? "Listing today" : String(filters.year);
  const tab = (active: boolean) => `rounded-lg px-3.5 py-2 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-400 ${active ? "bg-green-500 text-slate-950" : "text-slate-300 hover:bg-slate-800"}`;

  return (
    <>
      {/* Summary (navy band) */}
      <section aria-label="Listed IPO summary" className="ipoweb-navy bg-[#0b1736]">
        <div className="mx-auto grid max-w-[1500px] grid-cols-2 gap-3 px-5 pb-8 max-md:px-3 sm:grid-cols-3 lg:grid-cols-5">
          <Stat label="Total Listed IPOs" value={summary.listed.toLocaleString("en-IN")} hint={yearLabel} />
          {summary.averageGain === null
            ? <Stat label="Average Listing Gain" value="--" hint="No listing prices available" />
            : <Stat label="Average Listing Gain" value={pct(summary.averageGain)} tone={summary.averageGain >= 0 ? "up" : "down"} hint={`Based on ${summary.withGain} IPO${summary.withGain === 1 ? "" : "s"} with a listing price`} />}
          <Stat label="Gainers" value={String(summary.gainers)} tone="up" hint="Listed above issue price" />
          <Stat label="Losers" value={String(summary.losers)} tone="down" hint="Listed below issue price" />
          <Stat label="Listing Price Awaited" value={String(summary.awaitingPrice)} hint="Listed; price not yet recorded" />
        </div>
      </section>

      <div className="mx-auto grid max-w-[1500px] gap-6 px-5 py-8 max-md:px-3 xl:grid-cols-[minmax(0,1fr)_300px] xl:items-start">
        <section aria-labelledby="listed-table-heading" className="min-w-0">
          <h2 id="listed-table-heading" className="sr-only">Listed IPO table</h2>
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-700/60 bg-slate-900 p-3 shadow-sm">
            <div role="group" aria-label="Filter by IPO type" className="flex gap-1">
              {([["ALL", "All IPOs"], ["MAINBOARD", "Mainboard"], ["SME", "SME"]] as const).map(([value, label]) => (
                <button key={value} type="button" aria-pressed={filters.type === value} onClick={() => update({ type: value })} className={tab(filters.type === value)}>{label}</button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-sm font-bold text-slate-300">
              Year
              <select value={String(filters.year)} onChange={(e) => update({ year: e.target.value === "ALL" || e.target.value === "TODAY" ? e.target.value : Number(e.target.value) })} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-green-500 focus:outline-none">
                <option value="ALL">All years</option>
                <option value="TODAY">Listing today</option>
                {archive.years.map(({ year }) => <option key={year} value={year}>{year}</option>)}
              </select>
            </label>
            <label className="ml-auto flex min-w-[12rem] flex-1 items-center gap-2 text-sm font-bold text-slate-300 sm:flex-none">
              <span className="sr-only">Search company</span>
              <input type="search" value={filters.query} onChange={(e) => update({ query: e.target.value })} placeholder="Search company…" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-green-500 focus:outline-none sm:w-64" />
            </label>
          </div>

          <p className="mt-3 text-sm text-slate-400" aria-live="polite">{visible.length} IPO{visible.length === 1 ? "" : "s"} · {yearLabel}{filters.query.trim() ? ` · “${filters.query.trim()}”` : ""}</p>

          {visible.length === 0 ? (
            <div className="mt-3 rounded-xl border border-slate-700/60 bg-slate-900 p-10 text-center shadow-sm">
              <p className="font-bold">No listed IPOs match these filters.</p>
              <button type="button" onClick={() => update({ type: "ALL", year: "ALL", query: "" })} className="mt-3 text-sm font-bold text-green-400 hover:underline">Clear filters</button>
            </div>
          ) : (
            <div className="mobile-table-shell mt-3 overflow-hidden rounded-xl border border-slate-700/60 bg-slate-900 shadow-sm">
              <p className="border-b border-slate-800 px-4 py-2 text-xs font-bold text-slate-400 lg:hidden" aria-hidden="true">Swipe horizontally to view all columns →</p>
              <div className="mobile-table-scroll overflow-x-auto">
                <table className="w-full min-w-[860px] border-collapse text-sm">
                  <caption className="sr-only">Listed IPOs with issue price, listing price and listing gain</caption>
                  <thead className="bg-slate-950">
                    <tr className="text-left text-[11px] font-black uppercase tracking-wide text-slate-400">
                      <th scope="col" className="px-4 py-3 max-lg:sticky max-lg:left-0 max-lg:z-20 max-lg:bg-slate-950">Company</th>
                      <th scope="col" className="px-3 py-3">Type</th>
                      <th scope="col" className="px-3 py-3" aria-sort={sortDesc ? "descending" : "ascending"}>
                        <button type="button" onClick={() => setSortDesc((d) => !d)} className="inline-flex items-center gap-1 uppercase hover:text-green-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-400">
                          Listing Date <span aria-hidden="true">{sortDesc ? "↓" : "↑"}</span><span className="sr-only">, sort {sortDesc ? "oldest first" : "newest first"}</span>
                        </button>
                      </th>
                      <th scope="col" className="px-3 py-3 text-right">Issue Price</th>
                      <th scope="col" className="px-3 py-3 text-right">Listing Price</th>
                      <th scope="col" className="px-3 py-3 text-right">Listing Gain / Loss</th>
                      <th scope="col" className="px-3 py-3">Issue Size</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((r) => (
                      <tr key={r.slug} className="border-t border-slate-700/60 transition-colors hover:bg-slate-800/60">
                        <th scope="row" className="px-4 py-3 text-left font-bold max-lg:sticky max-lg:left-0 max-lg:z-10 max-lg:max-w-[180px] max-lg:bg-slate-900">
                          <Link href={`/ipo/${r.slug}`} className="text-white hover:text-green-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-400">{r.name}</Link>
                        </th>
                        <td className="px-3 py-3">
                          <span className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-black ${r.category === "MAINBOARD" ? "border-sky-500/30 bg-sky-500/10 text-sky-400" : r.category === "SME" ? "border-yellow-500/30 bg-yellow-500/10 text-yellow-400" : "border-slate-600 text-slate-300"}`}>{r.typeLabel}</span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-200">
                          {dateLabel(r)}
                          {r.scheduled ? <span className="ml-2 rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-black uppercase text-blue-300">Scheduled</span> : null}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{inr(r.issuePrice)}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">{inr(r.listingPrice)}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-right">
                          {r.awaitingPrice
                            ? <span className="rounded-md border border-yellow-500/40 bg-yellow-500/10 px-2 py-0.5 text-[11px] font-black uppercase tracking-wide text-yellow-400">Listing Price Awaited</span>
                            : <GainBadge gain={r.gain} />}
                        </td>
                        <td className="max-w-[220px] px-3 py-3 text-slate-300"><span className="line-clamp-2">{r.issueSize ?? "--"}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {pages > 1 && (
            <nav aria-label="Listed IPO pages" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
              <p className="text-slate-400">Showing {(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, visible.length)} of {visible.length}</p>
              <div className="flex gap-2">
                <button type="button" disabled={current === 1} onClick={() => setPage(current - 1)} className="rounded-lg border border-slate-700 px-3 py-1.5 font-bold disabled:opacity-40 hover:border-green-500">← Previous</button>
                <span className="px-2 py-1.5 font-bold tabular-nums" aria-current="page">{current} / {pages}</span>
                <button type="button" disabled={current === pages} onClick={() => setPage(current + 1)} className="rounded-lg border border-slate-700 px-3 py-1.5 font-bold disabled:opacity-40 hover:border-green-500">Next →</button>
              </div>
            </nav>
          )}
        </section>

        <aside aria-label="Listed IPO archive" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
          <section aria-labelledby="year-summary" className="rounded-xl border border-slate-700/60 bg-slate-900 p-4 shadow-sm">
            <h2 id="year-summary" className="text-sm font-black uppercase tracking-wide">IPO Summary · {yearLabel}</h2>
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
              <dt className="text-slate-400">Listed</dt><dd className="text-right font-black tabular-nums">{summary.listed}</dd>
              <dt className="text-slate-400">Mainboard</dt><dd className="text-right font-black tabular-nums text-sky-400">{summary.mainboard}</dd>
              <dt className="text-slate-400">SME</dt><dd className="text-right font-black tabular-nums text-yellow-400">{summary.sme}</dd>
              <dt className="text-slate-400">Gainers</dt><dd className="text-right font-black tabular-nums text-green-400">{summary.gainers}</dd>
              <dt className="text-slate-400">Losers</dt><dd className="text-right font-black tabular-nums text-red-400">{summary.losers}</dd>
            </dl>
          </section>
          <nav aria-labelledby="year-archive" className="rounded-xl border border-slate-700/60 bg-slate-900 p-4 shadow-sm">
            <h2 id="year-archive" className="text-sm font-black uppercase tracking-wide">Year-wise Archive</h2>
            <ul className="mt-2 divide-y divide-slate-800 text-sm">
              {archive.years.map(({ year, count }) => (
                <li key={year}>
                  <button type="button" aria-pressed={filters.year === year} onClick={() => update({ year })} className={`flex w-full items-center justify-between py-2 font-bold hover:text-green-400 ${filters.year === year ? "text-green-400" : ""}`}>
                    <span>{year} IPOs</span><span className="tabular-nums text-slate-400">{count}</span>
                  </button>
                </li>
              ))}
              {archive.undated > 0 && <li className="flex justify-between py-2 text-slate-400"><span>Year not recorded</span><span className="tabular-nums">{archive.undated}</span></li>}
            </ul>
            {filters.year !== "ALL" && <button type="button" onClick={() => update({ year: "ALL" })} className="mt-2 text-xs font-bold text-green-400 hover:underline">Show all years</button>}
          </nav>
        </aside>
      </div>
    </>
  );
}
