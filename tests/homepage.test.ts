import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { issuePriceFromBand, isListingToday, listsOnNSE, normalizeListingDate, selectTodaysListings, istCalendarDate, type ListingCandidate } from "@/lib/todaysListings";
import { getMarketDataProvider, priceMove, formatSigned } from "@/lib/marketData";

const TODAY = "2026-11-22";
const NOW = new Date("2026-11-22T06:00:00Z");
const ipo = (o: Partial<ListingCandidate>): ListingCandidate => ({ name: "Acme Tech", slug: "acme-tech", type: "MAINBOARD", priceBand: "₹100 - 108", listingExchange: "NSE, BSE", listingDate: TODAY, ...o });

test("IST calendar date is used (late UTC evening is already the next day in India)", () => {
  assert.equal(istCalendarDate(new Date("2026-11-21T19:00:00Z")), "2026-11-22");
  assert.equal(istCalendarDate(new Date("2026-11-21T18:00:00Z")), "2026-11-21");
});

test("listing date formats in the IPO collection are normalized", () => {
  assert.equal(normalizeListingDate("2026-11-22"), "2026-11-22");
  assert.equal(normalizeListingDate("22 Nov 2026"), "2026-11-22");
  assert.equal(normalizeListingDate("22-11-2026"), "2026-11-22");
  assert.equal(normalizeListingDate("22 Nov "), "--11-22");
  assert.equal(normalizeListingDate("TBA"), null);
});

test("no IPO listing today → empty", () => {
  assert.deepEqual(selectTodaysListings([ipo({ listingDate: "2026-11-25" }), ipo({ listingDate: "" })], TODAY, NOW), []);
});

test("one IPO listing today", () => {
  const result = selectTodaysListings([ipo({}), ipo({ name: "Other", slug: "other", listingDate: "2026-11-25" })], TODAY, NOW);
  assert.deepEqual(result, [{ name: "Acme Tech", slug: "acme-tech", type: "MAINBOARD", nseSymbol: null, issuePrice: 108, isin: null, listingPrice: null, listingGain: null, listingGainAmount: null, exchanges: ["NSE", "BSE"] }]);
});

test("multiple IPOs listing today are all shown", () => {
  const result = selectTodaysListings([ipo({}), ipo({ name: "Beta SME", slug: "beta", type: "SME", listingExchange: "NSE SME", priceBand: "50 - 52", nseSymbol: "BETA" })], TODAY, NOW);
  assert.deepEqual(result.map((r) => [r.slug, r.issuePrice, r.nseSymbol]), [["acme-tech", 108, null], ["beta", 52, "BETA"]]);
});

test("previous day's IPO does not appear; next day it drops off automatically", () => {
  assert.deepEqual(selectTodaysListings([ipo({ listingDate: "2026-11-21" })], TODAY, NOW), []);
  assert.equal(selectTodaysListings([ipo({})], "2026-11-23", NOW).length, 0);
});

test("NSE only: BSE-only listings excluded; mainboard without exchange included; SME without exchange excluded", () => {
  assert.equal(listsOnNSE({ listingExchange: "BSE SME", type: "SME" }), false);
  assert.equal(listsOnNSE({ listingExchange: "NSE EMERGE", type: "SME" }), true);
  assert.equal(listsOnNSE({ listingExchange: "", type: "MAINBOARD" }), true);
  assert.equal(listsOnNSE({ listingExchange: "", type: "SME" }), false);
});

test("year-less legacy dates count only on recently updated records", () => {
  assert.equal(isListingToday(ipo({ listingDate: "22 Nov", updatedAt: new Date("2026-11-10") }), TODAY, NOW), true);
  assert.equal(isListingToday(ipo({ listingDate: "22 Nov", updatedAt: new Date("2025-11-10") }), TODAY, NOW), false);
  assert.equal(isListingToday(ipo({ listingDate: "22 Nov" }), TODAY, NOW), false);
});

test("issue price = upper end of price band; gain/loss formula", () => {
  assert.equal(issuePriceFromBand("₹1,050 - 1,105"), 1105);
  assert.equal(issuePriceFromBand("52"), 52);
  assert.equal(issuePriceFromBand(""), null);
  assert.deepEqual(priceMove(120, 100), { absolute: 20, percent: 20, direction: "up" });
  assert.deepEqual(priceMove(90, 100), { absolute: -10, percent: -10, direction: "down" });
  assert.equal(priceMove(null, 100), null, "no live price → no fabricated move");
  assert.equal(formatSigned(-10), "−10.00");
});

test("no provider connected: indices and listing prices are null, never fabricated", async () => {
  const provider = getMarketDataProvider();
  const indices = await provider.getIndices();
  assert.equal(indices.status, "NOT_CONNECTED");
  assert.deepEqual(indices.data.map((q) => q.name), ["NIFTY 50", "BANK NIFTY", "SENSEX"]);
  assert.ok(indices.data.every((q) => q.value === null && q.change === null && q.changePercent === null));
  const prices = await provider.getNSEListingPrices(["BETA"]);
  assert.equal(prices.data[0].lastPrice, null);
});

test("strips render '--', 'Live Data Not Connected' and 'Price Unavailable'", async () => {
  const { MarketIndicesStrip } = await import("@/app/components/home/MarketIndicesStrip");
  const { TodaysListingsStrip } = await import("@/app/components/home/TodaysListingsStrip");
  const indices = renderToStaticMarkup(await MarketIndicesStrip());
  assert.match(indices, /NIFTY 50/); assert.match(indices, /BANK NIFTY/); assert.match(indices, /SENSEX/);
  assert.match(indices, /Live Data Not Connected/);
  assert.equal((indices.match(/>--</g) || []).length, 3, "three index values shown as --");

  const none = renderToStaticMarkup(await TodaysListingsStrip({ listings: [] }));
  assert.match(none, /No IPO listed today/);
  const one = renderToStaticMarkup(await TodaysListingsStrip({ listings: [{ name: "Acme Tech", slug: "acme-tech", nseSymbol: null, issuePrice: 108, listingPrice: null, listingGain: null, listingGainAmount: null, isin: null, exchanges: ["NSE", "BSE"] as ("NSE" | "BSE")[] }] }));
  assert.match(one, /₹108\.00/); assert.match(one, />Pending</); assert.doesNotMatch(one, /Live Price|Last Traded/i, "no live price in this section");
  assert.doesNotMatch(one, /ipoweb-ticker-track/, "single IPO is static");
  const many = renderToStaticMarkup(await TodaysListingsStrip({ listings: [{ name: "A", slug: "a", nseSymbol: "A", issuePrice: 10, listingPrice: null, listingGain: null, listingGainAmount: null, isin: null, exchanges: ["NSE", "BSE"] as ("NSE" | "BSE")[] }, { name: "B", slug: "b", nseSymbol: null, issuePrice: 20, listingPrice: null, listingGain: null, listingGainAmount: null, isin: null, exchanges: ["NSE", "BSE"] as ("NSE" | "BSE")[] }] }));
  assert.doesNotMatch(many, /ipoweb-ticker/, "multiple IPOs do not auto-scroll");
  assert.doesNotMatch(many, /ipoweb-ticker-clone|aria-hidden="true"/, "no duplicated ticker copy");
  assert.equal((many.match(/<tr class="whitespace-nowrap"/g) || []).length, 2, "one row per IPO");
  assert.equal((many.match(/href="\/ipo\//g) || []).length, 2, "each IPO rendered once");
});

test("news sections: empty and error states, View All link", async () => {
  const { BreakingNewsSection, LatestIPONewsSection } = await import("@/app/components/home/HomeNews");
  const empty = renderToStaticMarkup(BreakingNewsSection({ items: [] }));
  assert.match(empty, /No market news has been published yet/);
  assert.match(empty, /href="\/market-news"/);
  assert.match(empty, /View All Market News/);
  assert.match(renderToStaticMarkup(BreakingNewsSection({ items: [], error: true })), /temporarily unavailable/);
  assert.match(renderToStaticMarkup(LatestIPONewsSection({ items: [] })), /No IPO news has been published yet/);
});

test("Groww: verified index symbols, quote parsing, session status", async () => {
  const { GROWW_INDEX_SYMBOLS, parseGrowwQuote, isIndianMarketSession } = await import("@/lib/growwQuote");
  assert.deepEqual(GROWW_INDEX_SYMBOLS, {
    NIFTY_50: { exchange: "NSE", tradingSymbol: "NIFTY" },
    BANK_NIFTY: { exchange: "NSE", tradingSymbol: "BANKNIFTY" },
    SENSEX: { exchange: "BSE", tradingSymbol: "SENSEX" },
  });
  assert.deepEqual(parseGrowwQuote({ status: "SUCCESS", payload: { last_price: 24812.5, day_change: -40.1, day_change_perc: -0.16 } }), { value: 24812.5, change: -40.1, changePercent: -0.16 });
  assert.equal(parseGrowwQuote({ status: "FAILURE", payload: { last_price: 1 } }), null);
  assert.equal(parseGrowwQuote({ status: "SUCCESS", payload: { last_price: 0 } }), null, "no zero/fabricated price");
  assert.equal(parseGrowwQuote({ status: "SUCCESS", payload: { last_price: "24812" } }), null);
  assert.equal(parseGrowwQuote(null), null);
  assert.equal(isIndianMarketSession(new Date("2026-11-24T05:00:00Z")), true, "Tue 10:30 IST");
  assert.equal(isIndianMarketSession(new Date("2026-11-24T03:30:00Z")), false, "Tue 09:00 IST, pre-open");
  assert.equal(isIndianMarketSession(new Date("2026-11-24T10:30:00Z")), false, "Tue 16:00 IST");
  assert.equal(isIndianMarketSession(new Date("2026-11-22T05:00:00Z")), false, "Sunday");
});

test("market strip client: API body parsing and stale handling never invent values", async () => {
  const { snapshotFromApi, unavailable } = await import("@/app/components/home/MarketIndicesLive");
  const body = { status: "LIVE", provider: "Groww", updatedAt: "2026-11-24T05:00:00.000Z", indices: [{ id: "NIFTY_50", name: "NIFTY 50", exchange: "NSE", value: 25349.65, change: -450.95, changePercent: -1.75, asOf: "2026-11-24T05:00:00.000Z" }] };
  const parsed = snapshotFromApi(body);
  assert.equal(parsed?.status, "LIVE");
  assert.equal(parsed?.asOf, "2026-11-24T05:00:00.000Z");
  assert.equal(snapshotFromApi({ status: "BOGUS", indices: [] }), null);
  assert.equal(snapshotFromApi({ status: "LIVE" }), null);
  assert.equal(snapshotFromApi("<html>"), null);
  const gone = unavailable(parsed!);
  assert.equal(gone.status, "ERROR");
  assert.deepEqual(gone.data.map((q) => [q.value, q.change, q.changePercent]), [[null, null, null]]);
});


// Today's Listed IPO section (IST listing date; listing price/gain from the record; live price separate).
test("today's listings: today in, yesterday and upcoming out, any exchange", () => {
  const all = [
    ipo({ name: "Listed Today", slug: "t", listingExchange: "BSE SME", type: "SME", listingPrice: "₹120", priceBand: "₹95 - 100" }),
    ipo({ name: "Yesterday", slug: "y", listingDate: "2026-11-21" }),
    ipo({ name: "Upcoming", slug: "u", listingDate: "2026-11-27" }),
  ];
  const result = selectTodaysListings(all, TODAY, NOW);
  assert.deepEqual(result.map((r) => r.slug), ["t"], "BSE-only listings now included; no historical fallback");
  assert.deepEqual([result[0].issuePrice, result[0].listingPrice, result[0].listingGainAmount, result[0].listingGain, result[0].exchanges], [100, 120, 20, 20, ["BSE"]]);
  assert.deepEqual(selectTodaysListings(all.slice(1), TODAY, NOW), []);
});

test("listing gain uses recorded issue and listing prices only; stored GMP-based listingGain ignored", async () => {
  const { listingGainPercent, recordedListingPrice } = await import("@/lib/todaysListings");
  assert.equal(listingGainPercent(100, 90), -10);
  assert.equal(listingGainPercent(100, null), null, "missing listing price → no gain");
  assert.equal(recordedListingPrice(""), null);
  assert.equal(recordedListingPrice("₹1,234.50"), 1234.5);
  const [r] = selectTodaysListings([{ ...ipo({ listingPrice: "" }), listingGain: "+40%" } as never], TODAY, NOW);
  assert.deepEqual([r.listingPrice, r.listingGain], [null, null]);
});

test("Groww symbol mapping is conservative: unique equity match or nothing", async () => {
  const { matchIPOToEquity, namesMatch, isEquityISIN } = await import("@/lib/growwSymbolMatch");
  assert.equal(namesMatch("TEMPSENS INSTRUMENTS (INDIA) LIMITED", "Tempsens Instrum.(I)"), true);
  assert.equal(namesMatch("TEMPSENS INSTRUMENTS LIMITED", "Tempsens Instrum.(I)"), true, "trailing country initial optional");
  assert.equal(namesMatch("Vedant Poly Fabs", "Vedant Poly Fabs"), true);
  assert.equal(namesMatch("Vedant Poly Fabs", "Vedanta Ltd"), false);
  assert.equal(namesMatch("Alpha Beta Gamma", "Alpha"), false, "one word is too weak");
  assert.equal(isEquityISIN("INE148I07WR7"), false, "debenture");
  assert.equal(isEquityISIN("INE002A01018"), true);
  const rows = [
    { exchange: "NSE" as const, tradingSymbol: "VPFL", name: "Vedant Poly Fabs", isin: "INE0ABC01011" },
    { exchange: "BSE" as const, tradingSymbol: "VPFL", name: "Vedant Poly Fabs", isin: "INE0ABC01011" },
    { exchange: "NSE" as const, tradingSymbol: "AAA1", name: "Same Name Ltd", isin: "INE0AAA01011" },
    { exchange: "NSE" as const, tradingSymbol: "AAA2", name: "Same Name Ltd", isin: "INE0AAB01011" },
  ];
  assert.equal(matchIPOToEquity("VEDANT POLY FABS LIMITED", rows, ["NSE", "BSE"])?.tradingSymbol, "VPFL");
  assert.equal(matchIPOToEquity("VEDANT POLY FABS LIMITED", rows, ["BSE"])?.exchange, "BSE");
  assert.equal(matchIPOToEquity("Same Name Limited", rows, ["NSE"]), null, "ambiguous → no guess");
  assert.equal(matchIPOToEquity("Unknown Co", rows, ["NSE", "BSE"]), null);
});

test("ISIN resolution: exact equity ISIN wins over a misspelt IPO name; ambiguous or missing ISIN → unavailable", async () => {
  const { resolveInstrument } = await import("@/lib/growwSymbolMatch");
  // Rows as in Groww's instruments file (mocked; no network).
  const rows = [
    { exchange: "NSE" as const, tradingSymbol: "CRYSTALCP", name: "Crystal Crop Protect", isin: "INE101P01016" },
    { exchange: "BSE" as const, tradingSymbol: "CRYSTALCP", name: "Crystal Crop Protect", isin: "INE101P01016" },
    { exchange: "BSE" as const, tradingSymbol: "CRYSTAL", name: "Crystal Business Sys", isin: "INE994R01028" },
    { exchange: "NSE" as const, tradingSymbol: "DUP1", name: "Dup Co", isin: "INE000D01011" },
    { exchange: "NSE" as const, tradingSymbol: "DUP2", name: "Dup Co", isin: "INE000D01011" },
  ];
  const typo = { name: "CRYSTAL CROOP PROTECTION", exchanges: ["NSE", "BSE"] as const };
  assert.equal(resolveInstrument(typo, rows), null, "name alone does not match (typo)");
  assert.deepEqual(resolveInstrument({ ...typo, isin: "ine101p01016" }, rows), { exchange: "NSE", tradingSymbol: "CRYSTALCP", via: "ISIN", growwName: "Crystal Crop Protect" });
  assert.equal(resolveInstrument({ ...typo, exchanges: ["BSE"], isin: "INE101P01016" }, rows)?.exchange, "BSE", "exchange order respected");
  assert.equal(resolveInstrument({ name: "Dup Co", exchanges: ["NSE"], isin: "INE000D01011" }, rows), null, "two instruments for one ISIN → no guess");
  assert.equal(resolveInstrument({ name: "Crystal Crop Protect", exchanges: ["NSE"], isin: "INE999Z01019" }, rows), null, "ISIN not in Groww → unavailable (no name fallback)");
  assert.equal(resolveInstrument({ name: "Crystal Crop Protect", exchanges: ["NSE"], isin: "INE101P07016" }, rows), null, "non-equity ISIN rejected");
  assert.deepEqual(resolveInstrument({ name: "X", exchanges: ["NSE"], symbol: "XYZ" }, rows), { exchange: "NSE", tradingSymbol: "XYZ", via: "STORED_SYMBOL" }, "stored symbol is priority 2");
});

test("TTL cache: coalesces concurrent loads, never serves expired values", async () => {
  const { cachedFor, clearTTLCache } = await import("@/lib/ttlCache");
  clearTTLCache();
  let t = 1_000, loads = 0;
  const load = async () => { loads += 1; return loads; };
  const [a, b] = await Promise.all([cachedFor("k", 15_000, load, () => t), cachedFor("k", 15_000, load, () => t)]);
  assert.deepEqual([a, b, loads], [1, 1, 1], "one in-flight load shared");
  t += 14_000; assert.equal(await cachedFor("k", 15_000, load, () => t), 1, "still fresh");
  t += 2_000; assert.equal(await cachedFor("k", 15_000, load, () => t), 2, "expired → reloaded and awaited, not served stale");
});


test("Today's IPO Listings shows issue price, listing price and gain/loss in ₹ and % — never a live price", async () => {
  const { TodaysListingsStrip } = await import("@/app/components/home/TodaysListingsStrip");
  const base = { nseSymbol: null, isin: null, exchanges: ["NSE"] as ("NSE" | "BSE")[] };
  const html = renderToStaticMarkup(await TodaysListingsStrip({ listings: [
    { ...base, name: "Gainer", slug: "g", issuePrice: 100, listingPrice: 125.5, listingGain: 25.5, listingGainAmount: 25.5 },
    { ...base, name: "Loser", slug: "l", issuePrice: 200, listingPrice: 180, listingGain: -10, listingGainAmount: -20 },
    { ...base, name: "Flat", slug: "f", issuePrice: 50, listingPrice: 50, listingGain: 0, listingGainAmount: 0 },
    { ...base, name: "Pending", slug: "p", issuePrice: 272, listingPrice: null, listingGain: null, listingGainAmount: null },
  ] }));
  const card = (name: string) => html.slice(html.indexOf(`>${name}</a>`) + 1, html.indexOf("</tr>", html.indexOf(`>${name}</a>`)));
  const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  assert.match(text(card("Gainer")), /^Gainer ₹100\.00 ₹125\.50 \+₹25\.50 \+25\.50%$/);
  assert.match(card("Gainer"), /text-green-500/, "gain in green");
  assert.match(text(card("Loser")), /^Loser ₹200\.00 ₹180\.00 −₹20\.00 −10\.00%$/);
  assert.match(card("Loser"), /text-red-500/, "loss in red");
  assert.match(text(card("Flat")), /^Flat ₹50\.00 ₹50\.00 ₹0\.00 0\.00%$/);
  assert.match(text(card("Pending")), /^Pending ₹272\.00 Pending -- --$/, "no gain shown without a recorded listing price");
  assert.match(text(html.slice(html.indexOf("<thead"), html.indexOf("</thead>"))), /^IPO Issue Price Listing Price Gain \(₹\) Gain \(%\)$/, "only the five requested columns");
  assert.doesNotMatch(html, /Live Price|Last Traded|Groww/i, "live price removed from this section");
  assert.doesNotMatch(html, /ipoweb-ticker/, "static list");
});

test("listing gain uses only the recorded listing price (₹ and %), never GMP", () => {
  const [r] = selectTodaysListings([{ ...ipo({ listingPrice: "₹95", priceBand: "₹95 - 100" }), listingGain: "+30%" } as never], TODAY, NOW);
  assert.deepEqual([r.listingGainAmount, r.listingGain], [-5, -5]);
});

test("homepage IPO table order: UPCOMING → OPEN → CLOSED → LISTED, stable within a status", async () => {
  const { orderHomepageIPOs, statusPriority, toHomepageIPO } = await import("@/lib/homepageIPOView");
  const rec = (name: string, openDate: string, closeDate: string, listingDate: string) => toHomepageIPO({ name, slug: name.toLowerCase(), type: "MAINBOARD", openDate, closeDate, listingDate });
  // Input in the repository's newest-first order (statuses mixed).
  const input = [
    rec("Open A", "2026-11-20", "2026-11-23", "2026-11-26"),
    rec("Listed A", "2026-11-01", "2026-11-03", "2026-11-06"),
    rec("Upcoming A", "2026-11-25", "2026-11-27", "2026-12-02"),
    rec("Closed A", "2026-11-15", "2026-11-19", "2026-11-24"),
    rec("Open B", "2026-11-21", "2026-11-22", "2026-11-25"),
    rec("Upcoming B", "2026-11-24", "2026-11-26", "2026-12-01"),
    rec("Listed B", "2026-10-01", "2026-10-03", "2026-10-06"),
  ];
  const snapshot = JSON.stringify(input);
  const ordered = orderHomepageIPOs(input, TODAY).map((i) => i.name);
  assert.deepEqual(ordered, ["Upcoming A", "Upcoming B", "Open A", "Open B", "Closed A", "Listed A", "Listed B"]);
  assert.equal(JSON.stringify(input), snapshot, "records and their order in the input are not modified");
  // Case-insensitive priority, including the stored "CLOSE" spelling.
  assert.deepEqual(["upcoming", " Open ", "CLOSE", "closed", "Listed", "", "weird"].map(statusPriority), [0, 1, 2, 2, 3, 4, 4]);
  assert.ok(statusPriority("UPCOMING") < statusPriority("OPEN"), "old OPEN-first order no longer applies");
});

test("Today's IPO Listings layout: one compact row per IPO, stacked vertically, width capped, no scroll containers", async () => {
  const { TodaysListingsStrip } = await import("@/app/components/home/TodaysListingsStrip");
  const make = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `IPO ${i + 1} Ltd`, slug: `ipo-${i + 1}`, nseSymbol: null, isin: null, exchanges: ["NSE"] as ("NSE" | "BSE")[], issuePrice: 100 + i, listingPrice: i % 3 === 2 ? null : 110 + i, listingGain: i % 3 === 2 ? null : 10, listingGainAmount: i % 3 === 2 ? null : 10 }));
  for (const n of [1, 3, 4, 12]) {
    const html = renderToStaticMarkup(await TodaysListingsStrip({ listings: make(n) }));
    const rows = [...html.matchAll(/href="\/ipo\/(ipo-\d+)"/g)].map((m) => m[1]);
    assert.deepEqual(rows, Array.from({ length: n }, (_, i) => `ipo-${i + 1}`), `${n}: each IPO once, in order`);
    assert.equal((html.match(/<tr class="whitespace-nowrap"/g) || []).length, n, `${n}: one row per IPO`);
    assert.match(html, /<table[^>]*max-w-3xl/, "rows kept compact, not stretched across the page");
    assert.match(html, /<tbody class="divide-y divide-green-700\/20/, "subtle divider between rows");
    assert.doesNotMatch(html, /overflow-[xy]-(auto|scroll)|max-h-|snap-x|grid-cols-\d/, "no card grids or scroll containers (the page-column grid is shared with Today Closing IPOs)");
    assert.doesNotMatch(html, /Live Price|Last Traded/i);
    assert.match(html, new RegExp(`>${n} IPOs?<`), "count shown");
  }
});

test("Today's IPO Listings keeps the homepage type colours: Mainboard sky, SME yellow (incl. NSE/BSE SME), unknown neutral", async () => {
  const { TodaysListingsStrip } = await import("@/app/components/home/TodaysListingsStrip");
  const base = { nseSymbol: null, isin: null, exchanges: ["NSE"] as ("NSE" | "BSE")[], issuePrice: 100, listingPrice: 110, listingGain: 10, listingGainAmount: 10 };
  const html = renderToStaticMarkup(await TodaysListingsStrip({ listings: [
    { ...base, name: "Main Co", slug: "m", type: "MAINBOARD" },
    { ...base, name: "Sme Co", slug: "s", type: "SME" },
    { ...base, name: "Nse Sme Co", slug: "n", type: "NSE SME" },
    { ...base, name: "Unknown Co", slug: "u", type: null },
  ] }));
  const link = (slug: string) => html.match(new RegExp(`<a[^>]*href="/ipo/${slug}"[^>]*>`))![0];
  assert.match(link("m"), /text-sky-400/);
  assert.match(link("s"), /text-yellow-400/);
  assert.match(link("n"), /text-yellow-400/);
  assert.match(link("u"), /text-slate-100/);
  const [selected] = selectTodaysListings([{ ...ipo({}), type: " SME " } as never], TODAY, NOW);
  assert.equal(selected.type, "SME", "type comes from the IPO record");
});

test("Today Listed IPOs box matches the Today Closing IPOs box: same wrapper, width, border and a full-width green heading strip", async () => {
  const { TodaysListingsStrip } = await import("@/app/components/home/TodaysListingsStrip");
  const { ClosingTodayIPOs } = await import("@/app/components/home/ClosingTodayIPOs");
  const { selectClosingToday } = await import("@/lib/closingToday");
  const listed = renderToStaticMarkup(await TodaysListingsStrip({ listings: [] }));
  const closing = renderToStaticMarkup(ClosingTodayIPOs({ rows: selectClosingToday([{ name: "C Ltd", slug: "c", type: "MAINBOARD", openDate: "2026-12-01", closeDate: "2026-12-03", listingDate: "2026-12-08" }], new Date("2026-12-03T06:00:00Z")) })!);
  const box = (html: string) => html.match(/<div class="mx-auto max-w-\[1500px\][^"]*"><div class="xl:grid[^"]*"><div class="[^"]*rounded-lg border[^"]*">/)?.[0];
  assert.ok(box(listed), "listed box present");
  assert.equal(box(listed), box(closing), "identical wrapper, width and box classes");
  assert.match(listed, /<div class="flex items-center gap-2 bg-green-600 px-2\.5 py-1\.5"><h2 id="todays-listings" class="[^"]*font-black uppercase[^"]*text-\[#fff\]">Today Listed IPOs<\/h2>/, "full-width green strip at the top, white bold title");
  assert.match(listed, /No IPO listed today/);
});
