import "server-only";

import { createHash } from "node:crypto";
import { cachedFor } from "./ttlCache";
import { GROWW_INDEX_SYMBOLS, isIndianMarketSession, parseGrowwQuote, type GrowwIndexValues } from "./growwQuote";
import { MARKET_INDICES, type MarketIndexQuote, type MarketSnapshot } from "./marketData";

/**
 * Groww Trade API index quotes (server only). Credentials come from server env vars and are
 * never logged, returned or sent to the browser:
 *   GROWW_ACCESS_TOKEN                    — daily access token (expires 06:00 IST), or
 *   GROWW_API_KEY + GROWW_API_SECRET      — "approval" flow (needs daily approval on Groww Cloud).
 * Throttling: one in-process snapshot per CACHE_SECONDS (3 quote calls; expired data is never served),
 * far below Groww's
 * live-data limit of 10 req/s and 300 req/min.
 */
const API = "https://api.groww.in/v1";
const CACHE_SECONDS = 15;
const STALE_AFTER_MS = 2 * 60_000;
const TIMEOUT_MS = 5_000;
const HEADERS = { Accept: "application/json", "X-API-VERSION": "1.0" } as const;

/** 401: token invalid/expired → re-authenticate. */
class GrowwAuthError extends Error {}
/** 403: token valid but live-data access refused (entitlement) → keep the token. */
class GrowwForbiddenError extends Error {}

let cachedToken: { value: string; expiresAt: number } | null = null;

/** Groww access tokens expire daily at 06:00 IST (00:30 UTC). */
function nextTokenExpiry(now = Date.now()) {
  const d = new Date(now);
  const sixAmIST = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 30);
  return sixAmIST > now ? sixAmIST : sixAmIST + 86_400_000;
}

/** Groww returns expiry like "2024-07-01T12:34:56" (no zone); treat zone-less values as IST. */
function parseExpiry(expiry: unknown) {
  if (typeof expiry !== "string" || !expiry.trim()) return NaN;
  const value = expiry.trim();
  return Date.parse(/(Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}+05:30`);
}

async function accessToken(): Promise<string> {
  const direct = process.env.GROWW_ACCESS_TOKEN?.trim();
  if (direct) return direct;
  if (cachedToken && cachedToken.expiresAt - 60_000 > Date.now()) return cachedToken.value;

  const apiKey = process.env.GROWW_API_KEY?.trim();
  const secret = process.env.GROWW_API_SECRET?.trim();
  if (!apiKey || !secret) throw new GrowwAuthError("not configured");
  // Docs: timestamp is a 10-digit epoch-seconds string; checksum = sha256_hex(secret + timestamp).
  const timestamp = String(Math.floor(Date.now() / 1000));
  const checksum = createHash("sha256").update(`${secret}${timestamp}`).digest("hex");
  const res = await fetch(`${API}/token/api/access`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ key_type: "approval", checksum, timestamp }),
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new GrowwAuthError(`token request failed (${res.status})`);
  const body = (await res.json().catch(() => null)) as { token?: unknown; expiry?: unknown } | null;
  if (typeof body?.token !== "string" || !body.token) throw new GrowwAuthError("token missing in response");
  const reported = parseExpiry(body.expiry);
  cachedToken = { value: body.token, expiresAt: Number.isFinite(reported) ? Math.min(reported, nextTokenExpiry()) : nextTokenExpiry() };
  return cachedToken.value;
}

async function fetchQuote(token: string, symbol: { exchange: string; tradingSymbol: string }): Promise<GrowwIndexValues | null> {
  const query = new URLSearchParams({ exchange: symbol.exchange, segment: "CASH", trading_symbol: symbol.tradingSymbol });
  const res = await fetch(`${API}/live-data/quote?${query}`, {
    headers: { ...HEADERS, Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 401) throw new GrowwAuthError("quote rejected (401)");
  if (res.status === 403) throw new GrowwForbiddenError("live-data access forbidden (403)");
  if (!res.ok) {
    console.error(`Groww quote ${symbol.exchange}:${symbol.tradingSymbol} failed (HTTP ${res.status}${res.status === 429 ? ", rate limited" : ""}).`);
    return null;
  }
  return parseGrowwQuote(await res.json().catch(() => null));
}

export type CachedIndices = { fetchedAt: string; quotes: (GrowwIndexValues | null)[] };

/** One uncached round of 3 quote calls (exported for tests; production goes through the cache). */
export async function fetchIndices(): Promise<CachedIndices> {
  const fetchedAt = new Date().toISOString();
  try {
    const token = await accessToken();
    const quotes = await Promise.all(
      MARKET_INDICES.map((index) =>
        fetchQuote(token, GROWW_INDEX_SYMBOLS[index.id]).catch((error) => {
          if (error instanceof GrowwAuthError || error instanceof GrowwForbiddenError) throw error;
          return null; // one missing/failed index shows "--"; the others still display
        }),
      ),
    );
    return { fetchedAt, quotes };
  } catch (error) {
    if (error instanceof GrowwAuthError) cachedToken = null; // expired/revoked: re-authenticate next time
    // Sanitized: only our own fixed messages / HTTP status, never headers, tokens or response bodies.
    const detail = error instanceof GrowwAuthError ? `authentication: ${error.message}` : error instanceof GrowwForbiddenError ? error.message : error instanceof Error && error.name === "TimeoutError" ? "request timed out" : "request error";
    console.error(`Groww market data unavailable (${detail}).`);
    return { fetchedAt, quotes: MARKET_INDICES.map(() => null) };
  }
}

// Shared across requests/instances via the Next data cache (values only, never the token).

export async function getGrowwIndices(now: Date = new Date()): Promise<MarketSnapshot<MarketIndexQuote[]>> {
  // In-process cache: an expired snapshot is refetched (awaited), never served stale.
  return toSnapshot(await cachedFor("groww-indices", CACHE_SECONDS * 1000, fetchIndices), now);
}

/** Stale or empty data becomes ERROR with "--"; outside the session it is CLOSED, never LIVE. */
export function toSnapshot({ fetchedAt, quotes }: CachedIndices, now: Date = new Date()): MarketSnapshot<MarketIndexQuote[]> {
  const fresh = now.getTime() - Date.parse(fetchedAt) <= STALE_AFTER_MS;
  const usable = fresh && quotes.some(Boolean);
  return {
    status: usable ? (isIndianMarketSession(now) ? "LIVE" : "CLOSED") : "ERROR",
    provider: "Groww",
    asOf: usable ? fetchedAt : null,
    data: MARKET_INDICES.map((index, i) => {
      const quote = usable ? quotes[i] : null;
      return { ...index, value: quote?.value ?? null, change: quote?.change ?? null, changePercent: quote?.changePercent ?? null, asOf: quote ? fetchedAt : null };
    }),
  };
}

export type GrowwLTP = { exchange: "NSE" | "BSE"; tradingSymbol: string; lastPrice: number | null };

/** One LTP round (documented GET /v1/live-data/ltp, up to 50 symbols). Token handling as for indices. */
export async function fetchLTPUncached(symbols: { exchange: "NSE" | "BSE"; tradingSymbol: string }[]): Promise<{ fetchedAt: string; quotes: GrowwLTP[] }> {
  const fetchedAt = new Date().toISOString();
  const empty = symbols.map((s) => ({ ...s, lastPrice: null }));
  try {
    const token = await accessToken();
    const keys = symbols.slice(0, 50).map((s) => `${s.exchange}_${s.tradingSymbol}`);
    const query = new URLSearchParams({ segment: "CASH", exchange_symbols: keys.join(",") });
    const res = await fetch(`${API}/live-data/ltp?${query}`, { headers: { ...HEADERS, Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status === 401) { cachedToken = null; throw new GrowwAuthError("ltp rejected (401)"); }
    if (!res.ok) { console.error(`Groww LTP failed (HTTP ${res.status}${res.status === 429 ? ", rate limited" : ""}).`); return { fetchedAt, quotes: empty }; }
    const body = (await res.json().catch(() => null)) as { status?: string; payload?: Record<string, unknown> } | null;
    if (body?.status !== "SUCCESS" || !body.payload) return { fetchedAt, quotes: empty };
    return {
      fetchedAt,
      quotes: symbols.map((s) => {
        const v = body.payload![`${s.exchange}_${s.tradingSymbol}`];
        return { ...s, lastPrice: typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null };
      }),
    };
  } catch (error) {
    console.error(`Groww LTP unavailable (${error instanceof GrowwAuthError ? `authentication: ${error.message}` : "request error"}).`);
    return { fetchedAt, quotes: empty };
  }
}

/**
 * Last traded prices for individual stocks, cached 15 s (values only). LIVE inside the trading
 * session, CLOSED outside it ("Last Traded Price"). Never used for listing price or listing gain.
 */
export async function getGrowwLTP(symbols: { exchange: "NSE" | "BSE"; tradingSymbol: string }[], now: Date = new Date()) {
  if (!symbols.length) return { status: "CLOSED" as const, fetchedAt: null, quotes: [] as GrowwLTP[] };
  const key = symbols.map((s) => `${s.exchange}_${s.tradingSymbol}`).sort().join(",");
  const round = await cachedFor(`groww-ltp:${key}`, CACHE_SECONDS * 1000, () => fetchLTPUncached(symbols));
  const fresh = now.getTime() - Date.parse(round.fetchedAt) <= STALE_AFTER_MS;
  return {
    status: isIndianMarketSession(now) ? ("LIVE" as const) : ("CLOSED" as const),
    fetchedAt: fresh ? round.fetchedAt : null,
    quotes: fresh ? round.quotes : round.quotes.map((q) => ({ ...q, lastPrice: null })),
  };
}
