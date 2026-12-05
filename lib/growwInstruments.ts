import "server-only";

import { unstable_cache } from "next/cache";
import { equityISIN, nameTokens, resolveInstrument, type GrowwEquity, type InstrumentRequest, type InstrumentResolution } from "./growwSymbolMatch";

/** Groww's official instruments file (public asset documented in the Trade API docs). */
export const GROWW_INSTRUMENTS_URL = "https://growwapi-assets.groww.in/instruments/instrument.csv";
const TIMEOUT_MS = 15_000; // the file is ~20 MB; downloaded at most once per 6 h (cached result)

export type ResolveRequest = InstrumentRequest & { key: string };
export type ResolvedSymbol = InstrumentResolution;

/**
 * Streams the instruments file and keeps only CASH-segment EQ rows on NSE/BSE whose ISIN is one of
 * the requested ISINs, or whose first name token matches a request that has no stable identifier.
 * The ~20 MB file is never held in memory.
 */
export async function loadInstrumentCandidates(requests: InstrumentRequest[], fetcher: typeof fetch = fetch): Promise<GrowwEquity[]> {
  const isins = new Set(requests.map((r) => equityISIN(r.isin)).filter((v): v is string => Boolean(v)));
  const firstTokens = new Set(requests.filter((r) => !r.isin && !r.symbol).map((r) => nameTokens(r.name)[0]).filter(Boolean));
  if (!isins.size && !firstTokens.size) return [];
  const res = await fetcher(GROWW_INSTRUMENTS_URL, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok || !res.body) throw new Error(`instruments file unavailable (${res.status})`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const out: GrowwEquity[] = [];
  let buffer = "";
  let header: string[] | null = null;
  const take = (line: string) => {
    const cells = line.split(",");
    if (!header) { header = cells.map((c) => c.trim()); return; }
    const h = header;
    const get = (col: string) => cells[h.indexOf(col)]?.trim() ?? "";
    if (get("segment") !== "CASH" || get("instrument_type") !== "EQ") return;
    const exchange = get("exchange");
    if (exchange !== "NSE" && exchange !== "BSE") return;
    const name = get("name");
    const isin = get("isin").toUpperCase();
    if (!isins.has(isin) && !firstTokens.has(nameTokens(name)[0])) return;
    out.push({ exchange, tradingSymbol: get("trading_symbol"), name, isin });
  };
  for (;;) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) if (line) take(line.replace(/\r$/, ""));
    if (done) break;
  }
  if (buffer) take(buffer);
  return out;
}

/** Uncached resolution (exported for tests with a mocked fetcher). */
export async function resolveGrowwSymbolsUncached(requests: ResolveRequest[], fetcher: typeof fetch = fetch): Promise<Record<string, ResolvedSymbol>> {
  // Stored symbols need no download.
  const needFile = requests.filter((r) => r.isin || !r.symbol);
  const candidates = needFile.length ? await loadInstrumentCandidates(needFile, fetcher) : [];
  return Object.fromEntries(requests.map((r) => [r.key, resolveInstrument(r, candidates)]));
}

/** Resolved instruments are stable (ISIN → symbol); remember hits for a day in-process. */
const g = globalThis as typeof globalThis & { __ipowebResolved?: Map<string, { value: NonNullable<ResolvedSymbol>; expires: number }> };
const resolvedHits = (g.__ipowebResolved ??= new Map());
const MISS_RECHECK_MS = 30 * 60_000; // Groww adds newly listed stocks during the day; re-check misses every 30 min
const HIT_TTL_MS = 24 * 3600_000;
const identity = (r: ResolveRequest) => JSON.stringify([r.name, r.isin ?? "", r.symbol ?? "", r.exchanges]);

/**
 * Instrument resolution for today's listings. Hits are kept 24 h; misses are re-checked in a new
 * 30-minute window (shared data cache keyed by window), so a stock added to Groww's file later in
 * the day is picked up without downloading the ~20 MB file on every request.
 */
export async function resolveGrowwSymbols(requests: ResolveRequest[], now: number = Date.now()): Promise<Record<string, ResolvedSymbol>> {
  if (!requests.length) return {};
  const out: Record<string, ResolvedSymbol> = {};
  const pending: ResolveRequest[] = [];
  for (const r of requests) {
    const hit = resolvedHits.get(identity(r));
    if (hit && hit.expires > now) out[r.key] = hit.value;
    else pending.push(r);
  }
  if (pending.length) {
    const window = Math.floor(now / MISS_RECHECK_MS);
    const cacheKey = JSON.stringify(pending.map(identity).sort());
    const fresh = await unstable_cache(() => resolveGrowwSymbolsUncached(pending), ["groww-ipo-symbols-v3", cacheKey, String(window)], { revalidate: MISS_RECHECK_MS / 1000 })();
    for (const r of pending) {
      out[r.key] = fresh[r.key] ?? null;
      if (fresh[r.key]) resolvedHits.set(identity(r), { value: fresh[r.key]!, expires: now + HIT_TTL_MS });
    }
  }
  return out;
}
