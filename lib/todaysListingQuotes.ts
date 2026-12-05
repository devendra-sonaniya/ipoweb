import "server-only";

import { isGrowwConfigured } from "./marketData";
import type { TodaysListing } from "./todaysListings";

export type LiveQuote =
  | { available: true; exchange: "NSE" | "BSE"; symbol: string; via: "ISIN" | "STORED_SYMBOL" | "NAME"; lastPrice: number; marketOpen: boolean; asOf: string }
  | { available: false; reason: "NOT_CONFIGURED" | "NO_SYMBOL" | "NO_PRICE" | "PENDING" };

/**
 * Live / last traded price for today's listings via Groww (server only). The instrument is resolved
 * by ISIN first, then a stored verified symbol, then strict name matching (see resolveInstrument).
 * Independent of listing price and listing gain, which come only from the IPO record.
 */
export async function getTodaysListingQuotes(listings: TodaysListing[], options: { resolveTimeoutMs?: number } = {}): Promise<Record<string, LiveQuote>> {
  if (!listings.length) return {};
  if (!isGrowwConfigured()) return Object.fromEntries(listings.map((l) => [l.slug, { available: false, reason: "NOT_CONFIGURED" } as LiveQuote]));
  const [{ resolveGrowwSymbols }, { getGrowwLTP }] = await Promise.all([import("./growwInstruments"), import("./growwMarketData")]);

  let resolved: Awaited<ReturnType<typeof resolveGrowwSymbols>> = {};
  const resolving = resolveGrowwSymbols(listings.map((l) => ({ key: l.slug, name: l.name, exchanges: l.exchanges, isin: l.isin, symbol: l.nseSymbol })));
  // The homepage waits briefly; a slow first instrument-file download keeps running for the next poll.
  const timedOut = Symbol("timeout");
  const timer = new Promise<typeof timedOut>((resolve) => { if (options.resolveTimeoutMs) setTimeout(() => resolve(timedOut), options.resolveTimeoutMs); });
  try {
    const result = await (options.resolveTimeoutMs ? Promise.race([resolving, timer]) : resolving);
    if (result === timedOut) {
      resolving.catch(() => console.error("Groww instruments file unavailable; live prices skipped."));
      return Object.fromEntries(listings.map((l) => [l.slug, { available: false, reason: "PENDING" } as LiveQuote]));
    }
    resolved = result;
  } catch {
    console.error("Groww instruments file unavailable; live prices skipped.");
  }
  const symbols = listings.map((l) => resolved[l.slug]).filter((s): s is NonNullable<typeof s> => Boolean(s));
  const ltp = await getGrowwLTP(symbols.map(({ exchange, tradingSymbol }) => ({ exchange, tradingSymbol })));

  return Object.fromEntries(listings.map((l): [string, LiveQuote] => {
    const s = resolved[l.slug];
    if (!s) return [l.slug, { available: false, reason: "NO_SYMBOL" }];
    const q = ltp.quotes.find((x) => x.exchange === s.exchange && x.tradingSymbol === s.tradingSymbol);
    if (!q?.lastPrice || !ltp.fetchedAt) return [l.slug, { available: false, reason: "NO_PRICE" }];
    return [l.slug, { available: true, exchange: s.exchange, symbol: s.tradingSymbol, via: s.via, lastPrice: q.lastPrice, marketOpen: ltp.status === "LIVE", asOf: ltp.fetchedAt }];
  }));
}
