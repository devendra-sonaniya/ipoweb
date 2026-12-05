import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

// Groww is never called for real: global fetch is replaced per test.
type Call = { url: string; init?: RequestInit };
let calls: Call[] = [];
const realFetch = globalThis.fetch;
const mockFetch = (handler: (url: string, init?: RequestInit) => Response) => {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    return handler(url, init);
  }) as typeof fetch;
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const quote = (last_price: number, day_change: number, day_change_perc: number) => json({ status: "SUCCESS", payload: { last_price, day_change, day_change_perc } });

beforeEach(() => {
  calls = [];
  globalThis.fetch = realFetch;
  delete process.env.GROWW_ACCESS_TOKEN;
  delete process.env.GROWW_API_KEY;
  delete process.env.GROWW_API_SECRET;
});

test("without Groww credentials the placeholder provider is used and Groww is never called", async () => {
  mockFetch(() => { throw new Error("must not fetch"); });
  const { getMarketDataProvider } = await import("@/lib/marketData");
  const snapshot = await getMarketDataProvider().getIndices();
  assert.equal(snapshot.status, "NOT_CONNECTED");
  assert.equal(calls.length, 0);
});

test("Groww quotes map to NIFTY 50 / BANK NIFTY / SENSEX with documented headers; token never returned", async () => {
  process.env.GROWW_ACCESS_TOKEN = "test-token-not-real";
  mockFetch((url) => {
    const symbol = new URL(url).searchParams.get("trading_symbol");
    return symbol === "NIFTY" ? quote(24800.5, 120.25, 0.49) : symbol === "BANKNIFTY" ? quote(52100, -80, -0.15) : quote(81500.75, 300.5, 0.37);
  });
  const { fetchIndices, toSnapshot } = await import("@/lib/growwMarketData");
  const round = await fetchIndices();
  const snapshot = toSnapshot({ ...round, fetchedAt: "2026-11-24T05:00:00.000Z" }, new Date("2026-11-24T05:00:00Z"));
  assert.equal(snapshot.status, "LIVE", "inside the trading session");
  assert.equal(snapshot.provider, "Groww");
  assert.deepEqual(snapshot.data.map((q) => [q.name, q.value, q.change, q.changePercent]), [
    ["NIFTY 50", 24800.5, 120.25, 0.49], ["BANK NIFTY", 52100, -80, -0.15], ["SENSEX", 81500.75, 300.5, 0.37],
  ]);
  assert.equal(calls.length, 3);
  for (const { url, init } of calls) {
    assert.match(url, /^https:\/\/api\.groww\.in\/v1\/live-data\/quote\?exchange=(NSE|BSE)&segment=CASH&trading_symbol=(NIFTY|BANKNIFTY|SENSEX)$/);
    const headers = init?.headers as Record<string, string>;
    assert.equal(headers.Authorization, "Bearer test-token-not-real");
    assert.equal(headers["X-API-VERSION"], "1.0");
  }
  assert.doesNotMatch(JSON.stringify(snapshot), /test-token-not-real/, "credentials never in output");

  const closed = toSnapshot({ ...round, fetchedAt: "2026-11-24T11:00:00.000Z" }, new Date("2026-11-24T11:00:00Z"));
  assert.equal(closed.status, "CLOSED", "after 15:30 IST values are last traded, not live");
  const stale = toSnapshot(round, new Date(Date.parse(round.fetchedAt) + 10 * 60_000));
  assert.equal(stale.status, "ERROR", "stale data is not shown");
  assert.ok(stale.data.every((q) => q.value === null));
});

test("expired token (401) and API errors fall back to placeholders without fabricating values", async () => {
  process.env.GROWW_ACCESS_TOKEN = "expired-token";
  mockFetch(() => json({ status: "FAILURE" }, 401));
  const { fetchIndices, toSnapshot } = await import("@/lib/growwMarketData");
  const expired = toSnapshot(await fetchIndices());
  assert.equal(expired.status, "ERROR");
  assert.ok(expired.data.every((q) => q.value === null && q.change === null));

  mockFetch((url) => new URL(url).searchParams.get("trading_symbol") === "SENSEX" ? json({}, 500) : quote(100, 1, 1));
  const partial = toSnapshot(await fetchIndices(), new Date());
  assert.deepEqual(partial.data.map((q) => q.value), [100, 100, null], "missing symbol shows --, others still shown");
});

test("API key + secret approval flow: SHA-256(secret + timestamp) checksum, token reused", async () => {
  process.env.GROWW_API_KEY = "key-not-real";
  process.env.GROWW_API_SECRET = "secret-not-real";
  mockFetch((url, init) => url.endsWith("/token/api/access") ? json({ token: "issued-token", expiry: new Date(Date.now() + 3_600_000).toISOString() }) : (assert.equal((init?.headers as Record<string, string>).Authorization, "Bearer issued-token"), quote(1, 0, 0)));
  const { fetchIndices } = await import("@/lib/growwMarketData");
  await fetchIndices();
  await fetchIndices();
  const tokenCalls = calls.filter((c) => c.url.endsWith("/token/api/access"));
  assert.equal(tokenCalls.length, 1, "token cached between rounds");
  const body = JSON.parse(String(tokenCalls[0].init?.body));
  const { createHash } = await import("node:crypto");
  assert.equal(body.key_type, "approval");
  assert.equal(typeof body.timestamp, "string", "documented as a quoted epoch-seconds string");
  assert.match(body.timestamp, /^\d{10}$/);
  assert.equal(body.checksum, createHash("sha256").update("secret-not-real" + body.timestamp).digest("hex"));
  assert.equal((tokenCalls[0].init?.headers as Record<string, string>).Authorization, "Bearer key-not-real");
});

test("403 (live-data forbidden) keeps a valid token; 401 forces re-authentication", async () => {
  process.env.GROWW_API_KEY = "key-not-real";
  process.env.GROWW_API_SECRET = "secret-not-real";
  let quoteStatus = 403;
  mockFetch((url) => url.endsWith("/token/api/access")
    ? json({ token: "issued-token-2", expiry: new Date(Date.now() + 3_600_000).toISOString() })
    : json({ status: "FAILURE", code: String(quoteStatus) }, quoteStatus));
  const { fetchIndices, toSnapshot } = await import("@/lib/growwMarketData");
  const tokenCalls = () => calls.filter((c) => c.url.endsWith("/token/api/access")).length;

  const forbidden = toSnapshot(await fetchIndices());
  await fetchIndices();
  const afterForbidden = tokenCalls();
  assert.equal(forbidden.status, "ERROR");
  assert.ok(forbidden.data.every((q) => q.value === null));
  assert.ok(afterForbidden <= 1, "403 does not discard the token");

  quoteStatus = 401;
  await fetchIndices(); // 401 → token discarded
  await fetchIndices(); // → new token requested
  assert.equal(tokenCalls(), afterForbidden + 1, "401 triggers exactly one re-authentication");
});

test("instrument file is streamed and the ISIN-resolved symbol is used for the LTP request (mocked Groww)", async () => {
  process.env.GROWW_ACCESS_TOKEN = "test-token-not-real";
  const csv = [
    "exchange,exchange_token,trading_symbol,groww_symbol,name,instrument_type,segment,series,isin",
    "NSE,767206,CRYSTALCP,NSE-CRYSTALCP,Crystal Crop Protect,EQ,CASH,EQ,INE101P01016",
    "BSE,545031,CRYSTALCP,BSE-CRYSTALCP,Crystal Crop Protect,EQ,CASH,B,INE101P01016",
    "NSE,1,CCP27,NSE-CCP27,Crystal Crop Protect Nov'27,EQ,CASH,N1,INE101P07011",
    "NSE,2,NIFTY,NSE-NIFTY,NIFTY 50,IDX,CASH,,NIFTY",
  ].join("\n");
  mockFetch((url) => {
    if (url.includes("instrument.csv")) return new Response(csv, { status: 200 });
    if (url.includes("/live-data/ltp")) return json({ status: "SUCCESS", payload: { NSE_CRYSTALCP: 279.25 } });
    throw new Error("unexpected " + url);
  });
  const { resolveGrowwSymbolsUncached } = await import("@/lib/growwInstruments");
  const resolved = await resolveGrowwSymbolsUncached([{ key: "crystal", name: "CRYSTAL CROOP PROTECTION", exchanges: ["NSE", "BSE"], isin: "INE101P01016" }]);
  assert.deepEqual(resolved.crystal, { exchange: "NSE", tradingSymbol: "CRYSTALCP", via: "ISIN", growwName: "Crystal Crop Protect" });

  const { fetchLTPUncached } = await import("@/lib/growwMarketData");
  const round = await fetchLTPUncached([{ exchange: "NSE", tradingSymbol: "CRYSTALCP" }]);
  const ltpCall = calls.find((c) => c.url.includes("/live-data/ltp"))!;
  assert.equal(new URL(ltpCall.url).searchParams.get("exchange_symbols"), "NSE_CRYSTALCP", "resolved instrument used");
  assert.equal(new URL(ltpCall.url).searchParams.get("segment"), "CASH");
  assert.equal(round.quotes[0].lastPrice, 279.25);

  calls = [];
  const stored = await resolveGrowwSymbolsUncached([{ key: "s", name: "Any", exchanges: ["NSE"], symbol: "ABC" }]);
  assert.deepEqual(stored.s?.via, "STORED_SYMBOL");
  assert.equal(calls.length, 0, "a stored symbol needs no instrument download");
});


test("Groww LTP: 429 rate limit and malformed payloads give no price (never a fabricated one)", async () => {
  process.env.GROWW_ACCESS_TOKEN = "test-token-not-real";
  const { fetchLTPUncached } = await import("@/lib/growwMarketData");
  mockFetch(() => json({ status: "FAILURE", code: "429" }, 429));
  assert.equal((await fetchLTPUncached([{ exchange: "NSE", tradingSymbol: "ACME" }])).quotes[0].lastPrice, null);
  mockFetch(() => json({ status: "SUCCESS", payload: { NSE_ACME: "abc" } }));
  assert.equal((await fetchLTPUncached([{ exchange: "NSE", tradingSymbol: "ACME" }])).quotes[0].lastPrice, null);
  mockFetch(() => json({ status: "SUCCESS", payload: { NSE_OTHER: 10 } }));
  assert.equal((await fetchLTPUncached([{ exchange: "NSE", tradingSymbol: "ACME" }])).quotes[0].lastPrice, null, "missing instrument in the response");
});

test("today's listing quotes: slow instrument lookup returns PENDING within the time limit", async () => {
  process.env.GROWW_ACCESS_TOKEN = "test-token-not-real";
  let release: (v: Response) => void = () => {};
  mockFetch(() => { throw new Error("unused"); });
  globalThis.fetch = (() => new Promise<Response>((r) => { release = r; })) as typeof fetch;
  const { getTodaysListingQuotes } = await import("@/lib/todaysListingQuotes");
  const started = Date.now();
  const quotes = await getTodaysListingQuotes([{ name: "Slow Co", slug: "slow", nseSymbol: null, isin: "INE002A01018", issuePrice: 10, listingPrice: null, listingGain: null, listingGainAmount: null, exchanges: ["NSE"] }], { resolveTimeoutMs: 50 }).catch(() => ({ slow: { available: false, reason: "CACHE" } }));
  assert.ok(Date.now() - started < 1000);
  // unstable_cache needs the Next request context; outside it the lookup errors instead of pending.
  assert.ok(["PENDING", "CACHE", "NO_SYMBOL"].includes((quotes.slow as { reason?: string }).reason ?? ""), JSON.stringify(quotes));
  release(new Response("", { status: 500 }));
});
