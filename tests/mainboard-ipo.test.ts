import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMainboardRows, filterMainboard, issueSizeInCrore, mainboardArchive, mainboardInsights, sortMainboard, statusCounts, type MainboardSource } from "@/lib/mainboardView";

const today = new Date("2026-11-25T00:00:00");
const ipo = (o: Partial<MainboardSource>): MainboardSource => ({ name: "A Ltd", slug: "a", type: "MAINBOARD", priceBand: "₹95 to ₹100", openDate: "2026-11-24", closeDate: "2026-11-26", listingDate: "2026-12-01", ...o });
const SAMPLE = [
  ipo({ name: "Open Ltd", slug: "o", issueSize: "₹1,200 Cr", subscription: "2.4548x" }),
  ipo({ name: "Closing Today", slug: "t", closeDate: "2026-11-25", subscription: "0x" }),
  ipo({ name: "Soon Ltd", slug: "u", openDate: "2026-12-01", closeDate: "2026-12-03", listingDate: "2026-12-08" }),
  ipo({ name: "Closed Ltd", slug: "c", openDate: "2026-11-18", closeDate: "2026-11-20", listingDate: "2026-11-26", subscription: "40x", issueSize: "1,00,00,000 shares" }),
  ipo({ name: "Winner Ltd", slug: "w", openDate: "2026-09-01", closeDate: "2026-09-03", listingDate: "2026-09-08", listingPrice: "₹150", subscription: "100x", issueSize: "aggregating up to ₹500.50 Cr" }),
  ipo({ name: "Loser Ltd", slug: "l", openDate: "2026-08-01", closeDate: "2026-08-03", listingDate: "2026-08-08", listingPrice: "90", subscription: "0" }),
  ipo({ name: "No Year", slug: "n", openDate: "05 Oct", closeDate: "07 Oct", listingDate: "10 Oct" }),
  ipo({ name: "SME Co", slug: "s", type: "NSE SME" }),
];

test("only Mainboard records; status, closing today, subscription and actual listing gain", () => {
  const rows = buildMainboardRows(SAMPLE, today);
  assert.ok(!rows.some((r) => r.slug === "s"), "SME excluded");
  const by = (s: string) => rows.find((r) => r.slug === s)!;
  assert.deepEqual([by("o").status, by("o").subscription, by("o").issueSizeCr], ["OPEN", 2.4548, 1200]);
  assert.deepEqual([by("t").closesToday, by("t").subscription], [true, 0], "a real 0 while open is kept");
  assert.equal(by("u").status, "UPCOMING");
  assert.deepEqual([by("c").status, by("c").gain, by("c").issueSizeCr], ["CLOSED", null, null], "no listing yet → no gain; share count is not crore");
  assert.deepEqual([by("w").status, by("w").gain, by("w").listingPrice], ["LISTED", 50, 150]);
  assert.deepEqual([by("l").gain, by("l").subscription], [-10, null], "stored 0 after close is not reported");
  assert.equal(by("n").year, null, "date without a year gets no year");
});

test("counts, insights and archive come only from the records", () => {
  const rows = buildMainboardRows(SAMPLE, today);
  const c = statusCounts(rows);
  assert.equal(c.ALL, 7);
  assert.equal(c.OPEN, 2);
  assert.equal(c.CLOSE_TODAY, 1);
  assert.equal(c.UPCOMING, 1);
  assert.equal(c.CLOSED, 1);
  assert.equal(c.LISTED + c.CLOSED + c.OPEN + c.UPCOMING, 7);
  const i = mainboardInsights(rows);
  assert.deepEqual([i.issueSizeCr, i.issueSizeCount, i.averageGain, i.gainCount, i.best?.slug, i.worst?.slug], [1700.5, 2, 20, 2, "w", "l"]);
  assert.equal(i.averageSubscription, 70, "final subscriptions of closed/listed only: (40 + 100) / 2");
  assert.deepEqual(mainboardInsights([]).averageGain, null);
  assert.equal(mainboardArchive(rows).undated, 1);
});

test("filters, search, sorting work together", () => {
  const rows = buildMainboardRows(SAMPLE, today);
  const slugs = (r: typeof rows) => r.map((x) => x.slug);
  assert.deepEqual(slugs(filterMainboard(rows, { status: "CLOSE_TODAY", year: "ALL", query: "" })), ["t"]);
  assert.deepEqual(slugs(filterMainboard(rows, { status: "LISTED", year: 2026, query: "win" })), ["w"]);
  assert.deepEqual(slugs(sortMainboard(rows, "GAIN")).slice(0, 2), ["w", "l"]);
  assert.equal(sortMainboard(rows, "STATUS")[0].status, "OPEN");
  assert.equal(issueSizeInCrore("₹15 lakh"), null);
});

test("SME rows: SME, NSE SME and BSE SME included, Mainboard excluded; minimum investment is source text only", async () => {
  const { isSME } = await import("@/lib/mainboardView");
  const rows = buildMainboardRows([
    ipo({ name: "Plain SME", slug: "s1", type: "SME", lotSize: "1,200 Shares", minimumInvestment: "₹1,44,000" }),
    ipo({ name: "Emerge", slug: "s2", type: "NSE SME", lotSize: "1,000 Shares" }),
    ipo({ name: "BSE One", slug: "s3", type: "BSE SME", minimumInvestment: "N/A" }),
    ipo({ name: "Big Co", slug: "m1", type: "MAINBOARD" }),
  ], today, isSME);
  assert.deepEqual(rows.map((r) => r.slug), ["s1", "s2", "s3"]);
  assert.deepEqual(rows.map((r) => [r.lotSize, r.minimumInvestment]), [["1,200 Shares", "₹1,44,000"], ["1,000 Shares", null], [null, null]], "never calculated from lot size × price");
  assert.equal(isSME("Smeargle Mainboard"), false, "word match only");
});

test("Upcoming page rows: only UPCOMING, Mainboard and SME, type filter and soonest-first sort", () => {
  const rows = buildMainboardRows([
    ipo({ name: "Soon Main", slug: "sm", openDate: "2026-12-01", closeDate: "2026-12-03", listingDate: "2026-12-08" }),
    ipo({ name: "Soon SME", slug: "ss", type: "BSE SME", openDate: "2026-11-28", closeDate: "2026-12-02", listingDate: "2026-12-05" }),
    ipo({ name: "Open Now", slug: "op" }),
    ipo({ name: "Listed", slug: "li", openDate: "2026-09-01", closeDate: "2026-09-03", listingDate: "2026-09-08", listingPrice: "120" }),
  ], today, () => true).filter((r) => r.status === "UPCOMING");
  assert.deepEqual(rows.map((r) => [r.slug, r.category, r.typeLabel]).sort(), [["sm", "MAINBOARD", "MAINBOARD"], ["ss", "SME", "BSE SME"]]);
  assert.deepEqual(filterMainboard(rows, { status: "ALL", year: "ALL", query: "", type: "SME" }).map((r) => r.slug), ["ss"]);
  assert.deepEqual(filterMainboard(rows, { status: "ALL", year: "ALL", query: "", type: "ALL" }).length, 2);
  assert.deepEqual(sortMainboard(rows, "OLDEST").map((r) => r.slug), ["ss", "sm"], "opening soonest first");
});

test("Upcoming table fields: close date, GMP ₹ and %, only officially dated rows", () => {
  const today = new Date("2026-12-05T00:00:00");
  const rows = buildMainboardRows([
    { name: "Dated Ltd", slug: "dated", type: "Mainboard", priceBand: "₹95 - ₹100", gmp: "₹12", openDate: "2026-12-10", closeDate: "2026-12-12" },
    { name: "No Year Ltd", slug: "noyear", type: "SME", openDate: "10 Dec", closeDate: "12 Dec" },
    { name: "No GMP Ltd", slug: "nogmp", type: "SME", priceBand: "₹50", gmp: "--", openDate: "2026-12-15", closeDate: "2026-12-17" },
  ], today, () => true).filter((r) => r.status === "UPCOMING" && r.openISO && r.closeISO);
  assert.deepEqual(rows.map((r) => r.slug).sort(), ["dated", "nogmp"], "dates without a year are not shown");
  const dated = rows.find((r) => r.slug === "dated")!;
  assert.equal(dated.closeISO, "2026-12-12");
  assert.equal(dated.gmp, 12);
  assert.equal(dated.gmpPercent, 12);
  assert.equal(rows.find((r) => r.slug === "nogmp")!.gmp, null, "missing GMP stays null (—)");
});
