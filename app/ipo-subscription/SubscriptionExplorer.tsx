"use client";

import Link from "next/link";
import { Fragment, useEffect, useMemo, useState } from "react";
import { filterSubscriptions, formatMultiple, RECENT_DAYS, summarizeSubscriptions, type SubscriptionFilters, type SubscriptionRow } from "@/lib/subscriptionView";

const STATUS_STYLE: Record<SubscriptionRow["status"], string> = {
  OPEN: "border-green-500/40 bg-green-500/10 text-green-400",
  UPCOMING: "border-blue-500/40 bg-blue-500/10 text-blue-300",
  CLOSED: "border-slate-600 bg-slate-800 text-slate-300",
  LISTED: "border-sky-500/30 bg-sky-500/10 text-sky-400",
};
const TYPE_STYLE: Record<SubscriptionRow["category"], string> = {
  MAINBOARD: "border-sky-500/30 bg-sky-500/10 text-sky-400",
  SME: "border-yellow-500/30 bg-yellow-500/10 text-yellow-400",
  OTHER: "border-slate-600 text-slate-300",
};

/**
 * Value + a bar that fills up to 1x (fully subscribed). It never scales one IPO against another,
 * so the bar cannot exaggerate demand; the exact multiple is always printed.
 */
function Multiple({ value, upcoming, label }: { value: number | null; upcoming?: boolean; label: string }) {
  if (value === null) return <span className="text-xs text-slate-400" title={`${label}: not reported`}>{upcoming ? "Not open yet" : "Not reported"}</span>;
  const full = value >= 1;
  return (
    <span className="inline-flex min-w-[4.5rem] flex-col gap-1">
      <span className={`font-black tabular-nums ${full ? "text-green-400" : "text-yellow-400"}`}>{formatMultiple(value)}</span>
      <span className="h-1 w-16 overflow-hidden rounded-full bg-slate-700/60" aria-hidden="true">
        <span className={`block h-full rounded-full ${full ? "bg-green-500" : "bg-yellow-400"}`} style={{ width: `${Math.min(value, 1) * 100}%` }} />
      </span>
      <span className="sr-only">{full ? "fully subscribed" : "not yet fully subscribed"}</span>
    </span>
  );
}

function Details({ r }: { r: SubscriptionRow }) {
  const items: [string, string | null][] = [
    ["Open date", r.openDate], ["Close date", r.closeDate], ["Price band", r.priceBand], ["Lot size", r.lotSize], ["Minimum investment", r.minimumInvestment],
    ["Retail", formatMultiple(r.retail)], ["NII / HNI", formatMultiple(r.nii)], ["QIB", formatMultiple(r.qib)],
    ["Employee", formatMultiple(r.employee)], ["Shareholder", formatMultiple(r.shareholder)], ["Overall", formatMultiple(r.overall)],
  ];
  return (
    <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3 lg:grid-cols-4">
        {items.map(([k, v]) => (
          <div key={k}><dt className="text-xs text-slate-400">{k}</dt><dd className="font-bold tabular-nums">{v && v !== "--" ? v : <span className="font-normal text-slate-500">Not available</span>}</dd></div>
        ))}
      </dl>
      <div className="text-xs text-slate-400">
        <p>{r.updatedLabel ? `Last updated: ${r.updatedLabel}` : "Last updated: not recorded"}{r.source ? ` · Source: ${r.source}` : ""}{r.nseOnly ? " (overall figure covers NSE bids only)" : ""}</p>
        <Link href={`/ipo/${r.slug}`} className="mt-2 inline-block rounded-lg bg-green-500 px-4 py-2 text-sm font-black text-slate-950 hover:bg-green-400">View full IPO details →</Link>
      </div>
    </div>
  );
}

export default function SubscriptionExplorer({ rows, todayISO, initial }: { rows: SubscriptionRow[]; todayISO: string; initial: SubscriptionFilters }) {
  const [filters, setFilters] = useState(initial);
  const [expanded, setExpanded] = useState<string | null>(null);
  const summary = useMemo(() => summarizeSubscriptions(filterSubscriptions(rows, { ...filters, status: "ALL", query: "" }), todayISO), [rows, filters, todayISO]);
  const visible = useMemo(() => filterSubscriptions(rows, filters), [rows, filters]);
  const update = (patch: Partial<SubscriptionFilters>) => setFilters((f) => ({ ...f, ...patch }));

  useEffect(() => {
    const p = new URLSearchParams();
    if (filters.type !== "ALL") p.set("type", filters.type);
    if (filters.status !== "ALL") p.set("status", filters.status);
    if (filters.query.trim()) p.set("q", filters.query.trim());
    const next = `${window.location.pathname}${p.size ? `?${p}` : ""}`;
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, "", next);
  }, [filters]);

  const chip = (active: boolean) => `rounded-lg px-3 py-1.5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-400 ${active ? "bg-green-500 text-slate-950" : "text-slate-300 hover:bg-slate-800"}`;
  const toggle = (slug: string) => setExpanded((cur) => (cur === slug ? null : slug));

  return (
    <>
      <section aria-label="Subscription summary" className="ipoweb-navy bg-[#0b1736]">
        <div className="mx-auto grid max-w-[1500px] grid-cols-2 gap-3 px-5 pb-8 max-md:px-3 lg:grid-cols-4">
          <Card label="Currently Open IPOs" value={String(summary.open)} hint={summary.open ? "Bidding open now" : "No IPO is open right now"} />
          <Card label="Highest Overall Subscription" value={formatMultiple(summary.topOverall?.overall ?? null) ?? "--"} hint={summary.topOverall ? summary.topOverall.name : `No data for open or last ${RECENT_DAYS} days' IPOs`} href={summary.topOverall ? `/ipo/${summary.topOverall.slug}` : undefined} />
          <Card label="Highest Retail Subscription" value={formatMultiple(summary.topRetail?.retail ?? null) ?? "--"} hint={summary.topRetail ? summary.topRetail.name : `No data for open or last ${RECENT_DAYS} days' IPOs`} href={summary.topRetail ? `/ipo/${summary.topRetail.slug}` : undefined} />
          <Card label="Recently Closed IPOs" value={String(summary.recentlyClosed)} hint={`Closed in the last ${RECENT_DAYS} days`} />
        </div>
      </section>

      <div className="mx-auto max-w-[1500px] px-5 py-8 max-md:px-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-slate-700/60 bg-slate-900 p-3 shadow-sm">
          <div role="group" aria-label="Filter by IPO type" className="flex gap-1">
            {([["ALL", "All IPOs"], ["MAINBOARD", "Mainboard"], ["SME", "SME"]] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={filters.type === v} onClick={() => update({ type: v })} className={chip(filters.type === v)}>{l}</button>)}
          </div>
          <div role="group" aria-label="Filter by status" className="flex gap-1">
            {([["ALL", "Any status"], ["OPEN", "Open"], ["CLOSED", "Closed"], ["UPCOMING", "Upcoming"]] as const).map(([v, l]) => <button key={v} type="button" aria-pressed={filters.status === v} onClick={() => update({ status: v })} className={chip(filters.status === v)}>{l}</button>)}
          </div>
          <label className="ml-auto w-full sm:w-64">
            <span className="sr-only">Search company</span>
            <input type="search" value={filters.query} onChange={(e) => update({ query: e.target.value })} placeholder="Search company…" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-green-500 focus:outline-none" />
          </label>
        </div>

        <p className="mt-3 text-sm text-slate-400" aria-live="polite">{visible.length} IPO{visible.length === 1 ? "" : "s"} · Bars fill up to 1x (fully subscribed); the exact multiple is shown.</p>

        {visible.length === 0 ? (
          <div className="mt-3 rounded-xl border border-slate-700/60 bg-slate-900 p-10 text-center shadow-sm">
            <p className="font-bold">No IPOs match these filters.</p>
            <button type="button" onClick={() => update({ type: "ALL", status: "ALL", query: "" })} className="mt-3 text-sm font-bold text-green-400 hover:underline">Clear filters</button>
          </div>
        ) : (
          <>
            {/* Desktop / tablet table */}
            <div className="mt-3 hidden overflow-hidden rounded-xl border border-slate-700/60 bg-slate-900 shadow-sm md:block">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] border-collapse text-sm">
                  <caption className="sr-only">IPO subscription by investor category</caption>
                  <thead className="bg-slate-950">
                    <tr className="text-left text-[11px] font-black uppercase tracking-wide text-slate-400">
                      <th scope="col" className="px-4 py-3">Company</th>
                      <th scope="col" className="px-3 py-3">Type</th>
                      <th scope="col" className="px-3 py-3">Status</th>
                      <th scope="col" className="px-3 py-3">Retail</th>
                      <th scope="col" className="px-3 py-3">NII</th>
                      <th scope="col" className="px-3 py-3">QIB</th>
                      <th scope="col" className="px-3 py-3">Overall</th>
                      <th scope="col" className="px-3 py-3">Last Updated</th>
                      <th scope="col" className="px-3 py-3"><span className="sr-only">Details</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((r) => {
                      const open = expanded === r.slug;
                      const upcoming = r.status === "UPCOMING";
                      return (
                        <Fragment key={r.slug}>
                          <tr className="border-t border-slate-700/60 align-top hover:bg-slate-800/50">
                            <th scope="row" className="px-4 py-3 text-left">
                              <Link href={`/ipo/${r.slug}`} className="font-bold text-white hover:text-green-400 hover:underline">{r.name}</Link>
                              <span className="mt-0.5 block text-xs font-normal text-slate-400">{upcoming ? `Opens ${r.openDate}` : r.status === "OPEN" ? `Closes ${r.closeDate}` : `Closed ${r.closeDate}`}</span>
                            </th>
                            <td className="px-3 py-3"><span className={`whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-black ${TYPE_STYLE[r.category]}`}>{r.typeLabel}</span></td>
                            <td className="px-3 py-3"><span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-black ${STATUS_STYLE[r.status]}`}>{r.status}</span></td>
                            <td className="px-3 py-3"><Multiple value={r.retail} upcoming={upcoming} label="Retail" /></td>
                            <td className="px-3 py-3"><Multiple value={r.nii} upcoming={upcoming} label="NII" /></td>
                            <td className="px-3 py-3"><Multiple value={r.qib} upcoming={upcoming} label="QIB" /></td>
                            <td className="px-3 py-3"><Multiple value={r.overall} upcoming={upcoming} label="Overall" />{r.nseOnly && r.overall !== null ? <span className="block text-[10px] text-slate-400">NSE only</span> : null}</td>
                            <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-300">{r.updatedLabel ?? <span className="text-slate-500">--</span>}{r.source ? <span className="block text-slate-500">{r.source}</span> : null}</td>
                            <td className="px-3 py-3 text-right">
                              <button type="button" aria-expanded={open} aria-controls={`sub-${r.slug}`} onClick={() => toggle(r.slug)} className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-bold hover:border-green-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-400">
                                {open ? "Hide" : "Details"}<span className="sr-only"> for {r.name}</span>
                              </button>
                            </td>
                          </tr>
                          {open && <tr id={`sub-${r.slug}`} className="bg-slate-950/40"><td colSpan={9} className="px-4 py-4"><Details r={r} /></td></tr>}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile cards */}
            <ul className="mt-3 space-y-3 md:hidden">
              {visible.map((r) => {
                const upcoming = r.status === "UPCOMING";
                return (
                  <li key={r.slug} className="rounded-xl border border-slate-700/60 bg-slate-900 p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link href={`/ipo/${r.slug}`} className="font-bold text-white hover:text-green-400">{r.name}</Link>
                        <p className="mt-0.5 text-xs text-slate-400">{upcoming ? `Opens ${r.openDate}` : r.status === "OPEN" ? `Closes ${r.closeDate}` : `Closed ${r.closeDate}`}</p>
                      </div>
                      <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-black ${STATUS_STYLE[r.status]}`}>{r.status}</span>
                    </div>
                    <dl className="mt-3 grid grid-cols-4 gap-2 text-sm">
                      {([["Retail", r.retail], ["NII", r.nii], ["QIB", r.qib], ["Overall", r.overall]] as const).map(([k, v]) => (
                        <div key={k}><dt className="text-[10px] font-bold uppercase text-slate-400">{k}</dt><dd><Multiple value={v} upcoming={upcoming} label={k} /></dd></div>
                      ))}
                    </dl>
                    <details className="mt-3 text-sm">
                      <summary className="cursor-pointer text-xs font-bold text-green-400">More details · <span className={`rounded-full border px-1.5 text-[10px] ${TYPE_STYLE[r.category]}`}>{r.typeLabel}</span></summary>
                      <div className="mt-3"><Details r={r} /></div>
                    </details>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <p className="mt-6 text-sm leading-6 text-slate-400">
          Subscription multiples are informational and may be delayed or revised by the exchange. Where marked, the overall figure is synced from NSE and covers NSE bids only; category figures are entered by IPOWEB. They do not guarantee allotment or listing performance.
        </p>
      </div>
    </>
  );
}

function Card({ label, value, hint, href }: { label: string; value: string; hint: string; href?: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-300">{label}</p>
      <p className="mt-1 text-2xl font-black tabular-nums text-white">{value}</p>
      {href ? <Link href={href} className="mt-0.5 block truncate text-xs text-green-400 hover:underline">{hint}</Link> : <p className="mt-0.5 truncate text-xs text-slate-400">{hint}</p>}
    </div>
  );
}
