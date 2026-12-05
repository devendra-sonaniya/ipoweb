"use client";

import { useEffect, useRef, useState } from "react";
import type { MarketDataStatus, MarketIndexQuote, MarketSnapshot } from "@/lib/marketData";
import { formatMarketNumber, formatSigned } from "@/lib/marketFormat";

export type IndicesSnapshot = MarketSnapshot<MarketIndexQuote[]>;

/** Client polling: every 30 s while the market is live, every 5 min otherwise; paused in background tabs. */
export const LIVE_POLL_MS = 30_000;
export const IDLE_POLL_MS = 5 * 60_000;
/** Retry sooner after an error (still far below Groww limits; the server caches 15 s). */
export const ERROR_POLL_MS = 60_000;
/** Values older than this (e.g. repeated failed polls) are replaced by "--" rather than shown as current. */
export const CLIENT_STALE_MS = 2 * 60_000;

const STATUS_LABEL: Record<MarketDataStatus, string> = {
  LIVE: "Live",
  DELAYED: "Delayed",
  CLOSED: "Market Closed",
  NOT_CONNECTED: "Live Data Not Connected",
  ERROR: "Data Unavailable",
};

const updatedTime = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

export function unavailable(snapshot: IndicesSnapshot): IndicesSnapshot {
  return { ...snapshot, status: "ERROR", asOf: null, data: snapshot.data.map((q) => ({ ...q, value: null, change: null, changePercent: null, asOf: null })) };
}

/** Accepts the `/api/market-data/indices` body; anything malformed is rejected (null). */
export function snapshotFromApi(body: unknown): IndicesSnapshot | null {
  if (!body || typeof body !== "object") return null;
  const { status, provider, updatedAt, indices } = body as Record<string, unknown>;
  if (typeof status !== "string" || !(status in STATUS_LABEL) || !Array.isArray(indices)) return null;
  return { status: status as MarketDataStatus, provider: typeof provider === "string" ? provider : null, asOf: typeof updatedAt === "string" ? updatedAt : null, data: indices as MarketIndexQuote[] };
}

function IndexItem({ quote }: { quote: MarketIndexQuote }) {
  const dir = quote.change === null ? "none" : quote.change > 0 ? "up" : quote.change < 0 ? "down" : "flat";
  const tone = dir === "up" ? "text-green-400" : dir === "down" ? "text-red-400" : "text-slate-400";
  const arrow = dir === "up" ? "▲" : dir === "down" ? "▼" : "";
  return (
    <li className="min-w-0 flex-1 px-2 py-2 sm:flex sm:items-baseline sm:justify-center sm:gap-3 sm:px-4" aria-label={`${quote.name}: ${quote.value === null ? "data unavailable" : formatMarketNumber(quote.value)}`}>
      <span className="block truncate text-[10px] font-black uppercase tracking-wide text-slate-400 sm:text-xs">{quote.name}</span>
      <span className="block text-sm font-black tabular-nums text-white sm:text-base">{formatMarketNumber(quote.value)}</span>
      <span className={`block text-[10px] font-bold tabular-nums sm:text-xs ${tone}`}>
        {arrow ? <span aria-hidden="true">{arrow} </span> : null}
        {formatSigned(quote.change)} ({formatSigned(quote.changePercent, 2, "%")})
      </span>
    </li>
  );
}

/** Same markup as the original server strip; only the data refreshes. */
export function MarketIndicesLive({ initial, poll }: { initial: IndicesSnapshot; poll: boolean }) {
  const [snapshot, setSnapshot] = useState(initial);
  const latest = useRef(initial);

  useEffect(() => {
    if (!poll) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | null = null;
    let stopped = false;

    const schedule = () => {
      clearTimeout(timer);
      if (stopped || document.hidden) return;
      timer = setTimeout(refresh, latest.current.status === "LIVE" ? LIVE_POLL_MS : latest.current.status === "ERROR" ? ERROR_POLL_MS : IDLE_POLL_MS);
    };
    const refresh = async () => {
      if (controller || stopped) return; // one request at a time
      controller = new AbortController();
      let next = latest.current;
      try {
        const res = await fetch("/api/market-data/indices", { cache: "no-store", signal: controller.signal });
        next = (res.ok && snapshotFromApi(await res.json())) || next;
      } catch {
        if (stopped) return;
      } finally {
        controller = null;
      }
      if (!next.asOf || Date.now() - Date.parse(next.asOf) > CLIENT_STALE_MS) {
        if (next.status === "LIVE" || next.status === "CLOSED") next = unavailable(next);
      }
      latest.current = next;
      setSnapshot(next);
      schedule();
    };
    const onVisibility = () => (document.hidden ? clearTimeout(timer) : void refresh());
    const onOnline = () => void refresh();

    schedule();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
    };
  }, [poll]);

  const { status } = snapshot;
  return (
    <section aria-label="Market indices" className="ipoweb-navy border-b border-white/10 bg-[#0a1a3a]">
      <div className="mx-auto flex max-w-[1500px] items-center gap-2 px-3 sm:px-5">
        <ul className="flex min-w-0 flex-1 divide-x divide-white/10 text-center">
          {snapshot.data.map((quote) => <IndexItem key={quote.id} quote={quote} />)}
        </ul>
        <span
          className={`hidden shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold md:inline-flex ${status === "LIVE" ? "bg-green-500/15 text-green-400" : "bg-white/10 text-slate-300"}`}
          title={status === "NOT_CONNECTED" ? "No authorized live market data provider is connected yet." : snapshot.provider && snapshot.asOf ? `Source: ${snapshot.provider} · Updated ${updatedTime(snapshot.asOf)} IST${status === "CLOSED" ? " · last traded values" : ""}` : undefined}
        >
          <span className={`size-1.5 rounded-full ${status === "LIVE" ? "bg-green-400" : "bg-slate-500"}`} aria-hidden="true" />
          {STATUS_LABEL[status]}
        </span>
      </div>
      {status !== "LIVE" ? <p className="pb-1.5 text-center text-[10px] font-semibold text-slate-400 md:hidden">{STATUS_LABEL[status]}</p> : null}
    </section>
  );
}
