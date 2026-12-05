/**
 * Provider-independent market data contracts. No live provider is connected yet:
 * `notConnectedMarketData` returns explicit "unavailable" values so the UI shows
 * "--" instead of fabricated numbers. A licensed provider can later implement
 * `MarketDataProvider` without changing any UI component.
 */

export type MarketIndexId = "NIFTY_50" | "BANK_NIFTY" | "SENSEX";
/** CLOSED = provider data outside the trading session (last traded values, not live). */
export type MarketDataStatus = "LIVE" | "DELAYED" | "CLOSED" | "NOT_CONNECTED" | "ERROR";

export type MarketIndexQuote = {
  id: MarketIndexId;
  name: string;
  exchange: "NSE" | "BSE";
  value: number | null;
  change: number | null;
  changePercent: number | null;
  asOf: string | null; // ISO timestamp from the provider
};

export type ListingPriceQuote = {
  nseSymbol: string;
  lastPrice: number | null;
  asOf: string | null;
};

export type MarketSnapshot<T> = { status: MarketDataStatus; provider: string | null; data: T; asOf?: string | null };

export interface MarketDataProvider {
  readonly name: string;
  getIndices(): Promise<MarketSnapshot<MarketIndexQuote[]>>;
  getNSEListingPrices(symbols: string[]): Promise<MarketSnapshot<ListingPriceQuote[]>>;
}

export const MARKET_INDICES: ReadonlyArray<Pick<MarketIndexQuote, "id" | "name" | "exchange">> = [
  { id: "NIFTY_50", name: "NIFTY 50", exchange: "NSE" },
  { id: "BANK_NIFTY", name: "BANK NIFTY", exchange: "NSE" },
  { id: "SENSEX", name: "SENSEX", exchange: "BSE" },
];

export const notConnectedMarketData: MarketDataProvider = {
  name: "none",
  async getIndices() {
    return { status: "NOT_CONNECTED", provider: null, data: MARKET_INDICES.map((index) => ({ ...index, value: null, change: null, changePercent: null, asOf: null })) };
  },
  async getNSEListingPrices(symbols) {
    return { status: "NOT_CONNECTED", provider: null, data: symbols.map((nseSymbol) => ({ nseSymbol, lastPrice: null, asOf: null })) };
  },
};

/** True when Groww server credentials are present (checks presence only, never reads values out). */
export function isGrowwConfigured() {
  return typeof window === "undefined" && Boolean(process.env.GROWW_ACCESS_TOKEN?.trim() || (process.env.GROWW_API_KEY?.trim() && process.env.GROWW_API_SECRET?.trim()));
}

/** Groww Trade API for indices (server-only module, loaded lazily); listing prices stay unconnected. */
const growwMarketData: MarketDataProvider = {
  name: "Groww",
  async getIndices() {
    const { getGrowwIndices } = await import("./growwMarketData");
    return getGrowwIndices();
  },
  getNSEListingPrices: notConnectedMarketData.getNSEListingPrices,
};

/** Single switch point: Groww when configured on the server, otherwise explicit "--" placeholders. */
export function getMarketDataProvider(): MarketDataProvider {
  return isGrowwConfigured() ? growwMarketData : notConnectedMarketData;
}

export type PriceMove = { absolute: number; percent: number; direction: "up" | "down" | "flat" };

/** Gain/loss = current - issue; percent = gain / issue × 100. Null when either price is unknown. */
export function priceMove(current: number | null, base: number | null): PriceMove | null {
  if (current === null || base === null || !Number.isFinite(current) || !Number.isFinite(base) || base <= 0) return null;
  const absolute = current - base;
  return { absolute, percent: (absolute / base) * 100, direction: absolute > 0 ? "up" : absolute < 0 ? "down" : "flat" };
}

export { formatMarketNumber, formatSigned } from "./marketFormat";
