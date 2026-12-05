"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatIPODate } from "@/lib/formatIPODate";
import { getIPOStatus, parseIPODate } from "@/lib/allotmentButtonState";
import { getLatestManualGMPUpdate } from "@/lib/homepageIPO";

export type GMPTableIPO = {
  name: string;
  slug?: string;
  type?: string;
  priceBand?: string;
  gmp?: string;
  listingGain?: string;
  openDate?: string;
  closeDate?: string;
  listingDate?: string;
  status?: string;
  lastUpdated?: string;
  gmpHistory?: Array<{ date: string; value: string }>;
};

type BoardFilter = "ALL" | "MAINBOARD" | "SME";
type StageFilter = "UPCOMING" | "OPEN" | "CLOSE_TODAY" | "LISTED";
const DISPLAY_LIMIT = 15;

function ipoPath(ipo: GMPTableIPO) {
  const slug = ipo.slug || ipo.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `/ipo/${slug}`;
}

function statusClasses(status: string) {
  if (status === "OPEN") return "border-green-500/30 bg-green-500/15 text-green-400";
  if (status === "LISTED") return "border-blue-500/30 bg-blue-500/15 text-blue-300";
  if (status === "CLOSED") return "border-red-500/30 bg-red-500/15 text-red-400";
  return "border-yellow-500/30 bg-yellow-500/15 text-yellow-300";
}

export default function IPOGMPTable({ ipos }: { ipos: GMPTableIPO[] }) {
  const [boardFilter, setBoardFilter] = useState<BoardFilter>("ALL");
  const [stageFilter, setStageFilter] = useState<StageFilter | null>(null);
  const [showAll, setShowAll] = useState(false);

  const filteredIPOs = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return ipos.filter((ipo) => {
      const type = ipo.type?.trim().toUpperCase() || "";
      const boardMatches = boardFilter === "ALL"
        || (boardFilter === "MAINBOARD" && type === "MAINBOARD")
        || (boardFilter === "SME" && type.includes("SME"));
      if (!boardMatches || !stageFilter) return boardMatches;
      if (stageFilter === "CLOSE_TODAY") {
        return parseIPODate(ipo.closeDate)?.getTime() === today.getTime();
      }
      return getIPOStatus(ipo) === stageFilter;
    });
  }, [boardFilter, ipos, stageFilter]);

  const displayedIPOs = showAll ? filteredIPOs : filteredIPOs.slice(0, DISPLAY_LIMIT);
  const lastUpdate = useMemo(() => getLatestManualGMPUpdate(filteredIPOs), [filteredIPOs]);

  return <section className="mt-10" aria-labelledby="live-gmp-heading">
    <div className="flex items-end justify-between gap-4">
      <div><p className="text-xs font-black uppercase tracking-widest text-green-400">Market dashboard</p><h2 id="live-gmp-heading" className="mt-1 text-2xl font-black">Live IPO GMP</h2></div>
      <span className="rounded-full border border-green-500/30 bg-green-500/10 px-3 py-1 text-xs font-bold text-green-400">Live dataset</span>
    </div>
    <div className="ipo-table-toolbar mt-5 flex flex-wrap items-center gap-2">
      <div className="contents">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter IPOs by board">
          {(["ALL", "MAINBOARD", "SME"] as BoardFilter[]).map((filter) => <button key={filter} type="button" aria-pressed={boardFilter === filter} onClick={() => { setBoardFilter(filter); setShowAll(false); }} className={`rounded-lg border px-4 py-2 text-xs font-black transition ${boardFilter === filter ? filter === "MAINBOARD" ? "border-sky-500/40 bg-sky-500/20 text-sky-400" : filter === "SME" ? "border-yellow-500/40 bg-yellow-500/20 text-yellow-300" : "border-green-500 bg-green-500 text-slate-950" : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"}`}>{filter === "ALL" ? "All" : filter === "MAINBOARD" ? "Mainboard" : "SME"}</button>)}
        </div>
        <p className="order-last ml-auto text-xs font-bold text-blue-300">Last Update: {lastUpdate}</p>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter IPOs by status">
        {([['UPCOMING', 'Upcoming'], ['OPEN', 'Open'], ['CLOSE_TODAY', 'Close Today'], ['LISTED', 'Listed']] as const).map(([filter, label]) => <button key={filter} type="button" aria-pressed={stageFilter === filter} onClick={() => { setStageFilter((current) => current === filter ? null : filter); setShowAll(false); }} className={`rounded-lg border px-4 py-2 text-xs font-black transition ${stageFilter === filter ? statusClasses(filter === "CLOSE_TODAY" ? "CLOSED" : filter) : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"}`}>{label}</button>)}
      </div>
    </div>
    {displayedIPOs.length === 0 ? <p className="mt-5 rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center text-slate-400">No IPOs match the selected filters.</p> : <div data-ipo-table-container className="mobile-table-shell mt-5 overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"><div className="overflow-x-auto"><table className="w-full min-w-[980px] border-collapse border border-slate-700 text-sm [&_th]:border [&_td]:border [&_tbody_th]:border-slate-800 [&_tbody_td]:border-slate-800"><caption className="sr-only">Today&apos;s IPO grey market premium, price bands, dates and status</caption><thead className="bg-slate-950 text-[10px] uppercase tracking-wide text-slate-400"><tr>{["IPO Name", "Price Band", "GMP", "Est. Gain", "Open", "Close", "Listing", "Status"].map((heading) => <th key={heading} scope="col" className="border-b border-slate-700 px-4 py-4 text-left">{heading}</th>)}</tr></thead><tbody>{displayedIPOs.map((ipo) => { const status = getIPOStatus(ipo); return <tr key={ipo.slug || ipo.name} className="border-b border-slate-800 transition hover:bg-slate-800/60"><th scope="row" className="px-4 py-4 text-left font-black"><Link href={ipoPath(ipo)} className={`text-lg font-black leading-tight max-lg:text-sm max-sm:text-xs ${ipo.type?.toUpperCase() === "MAINBOARD" ? "text-sky-400" : ipo.type?.toUpperCase() === "SME" ? "text-yellow-400" : "text-white"}`}>{ipo.name}</Link></th><td className="px-4 py-4 font-semibold">{ipo.priceBand || "--"}</td><td className="px-4 py-4 font-black text-green-400">{ipo.gmp || "--"}</td><td className="px-4 py-4 font-black text-green-400">{ipo.listingGain || "--"}</td><td className="px-4 py-4">{formatIPODate(ipo.openDate, "--")}</td><td className="px-4 py-4">{formatIPODate(ipo.closeDate, "--")}</td><td className="px-4 py-4">{formatIPODate(ipo.listingDate, "--")}</td><td className="px-4 py-4"><span className={`rounded-full border px-2 py-1 text-[10px] font-black ${statusClasses(status)}`}>{status}</span></td></tr>; })}</tbody></table></div></div>}
    {!showAll && filteredIPOs.length > DISPLAY_LIMIT ? <div className="mt-5 text-center"><button type="button" onClick={() => setShowAll(true)} className="rounded-lg border border-green-500 px-5 py-2.5 text-sm font-black text-green-400 transition hover:bg-green-500 hover:text-slate-950">View All IPOs →</button></div> : null}
  </section>;
}
