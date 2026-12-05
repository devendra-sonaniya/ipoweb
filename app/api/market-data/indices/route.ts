import { NextResponse } from "next/server";
import { getMarketDataProvider } from "@/lib/marketData";

/** Normalized NIFTY 50 / BANK NIFTY / SENSEX snapshot. Never includes credentials. */
export async function GET() {
  const snapshot = await getMarketDataProvider().getIndices().catch(() => null);
  const body = snapshot
    ? { status: snapshot.status, provider: snapshot.provider, updatedAt: snapshot.asOf ?? null, indices: snapshot.data }
    : { status: "ERROR", provider: null, updatedAt: null, indices: [] };
  return NextResponse.json(body, {
    status: snapshot ? 200 : 503,
    headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30" },
  });
}
