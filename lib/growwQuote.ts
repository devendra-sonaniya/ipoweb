/**
 * Pure Groww helpers (no credentials, no network) shared by the server integration and tests.
 * Docs: https://groww.in/trade-api/docs/curl/live-data (Get Quote).
 */
import type { MarketIndexId } from "./marketData";

/**
 * Verified on 2026-11-24 against Groww's official instruments file
 * https://growwapi-assets.groww.in/instruments/instrument.csv (instrument_type IDX, segment CASH):
 *   NSE,NIFTY,NIFTY,NSE-NIFTY,NIFTY 50,IDX,CASH
 *   NSE,BANKNIFTY,BANKNIFTY,NSE-BANKNIFTY,NIFTY Bank,IDX,CASH
 *   BSE,1,SENSEX,BSE-SENSEX,Bse Sensex,IDX,CASH
 */
export const GROWW_INDEX_SYMBOLS: Record<MarketIndexId, { exchange: "NSE" | "BSE"; tradingSymbol: string }> = {
  NIFTY_50: { exchange: "NSE", tradingSymbol: "NIFTY" },
  BANK_NIFTY: { exchange: "NSE", tradingSymbol: "BANKNIFTY" },
  SENSEX: { exchange: "BSE", tradingSymbol: "SENSEX" },
};

export type GrowwIndexValues = { value: number; change: number | null; changePercent: number | null };

const finite = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Parses a Get Quote response. Returns null unless status is SUCCESS with a positive last_price. */
export function parseGrowwQuote(body: unknown): GrowwIndexValues | null {
  if (!body || typeof body !== "object") return null;
  const { status, payload } = body as { status?: unknown; payload?: Record<string, unknown> | null };
  if (status !== "SUCCESS" || !payload || typeof payload !== "object") return null;
  const value = finite(payload.last_price);
  if (value === null || value <= 0) return null;
  return { value, change: finite(payload.day_change), changePercent: finite(payload.day_change_perc) };
}

/**
 * Regular NSE/BSE equity session: Mon–Fri 09:15–15:30 IST. Outside it, prices are the last
 * traded values and must not be labelled live. Exchange holidays are not known here.
 */
export function isIndianMarketSession(now: Date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(now).map((p) => [p.type, p.value]),
  );
  if (parts.weekday === "Sat" || parts.weekday === "Sun") return false;
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);
  return minutes >= 9 * 60 + 15 && minutes <= 15 * 60 + 30;
}
