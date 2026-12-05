import { getMarketDataProvider, MARKET_INDICES } from "@/lib/marketData";
import { MarketIndicesLive, type IndicesSnapshot } from "./MarketIndicesLive";

/**
 * NIFTY 50, BANK NIFTY and SENSEX. Server-renders the current snapshot ("--" when no provider
 * or data), then the client refreshes it from /api/market-data/indices when a provider is set.
 */
export async function MarketIndicesStrip() {
  const snapshot: IndicesSnapshot = await getMarketDataProvider().getIndices().catch(() => ({
    status: "ERROR" as const,
    provider: null,
    asOf: null,
    data: MARKET_INDICES.map((index) => ({ ...index, value: null, change: null, changePercent: null, asOf: null })),
  }));
  return <MarketIndicesLive initial={snapshot} poll={snapshot.status !== "NOT_CONNECTED"} />;
}
