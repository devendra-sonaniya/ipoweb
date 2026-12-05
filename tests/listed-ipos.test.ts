import { test } from "node:test";
import assert from "node:assert/strict";
import { buildListedRows, filterListed, summarizeListed, yearArchive, type ListedIPOSource } from "@/lib/listedIPOs";

const TODAY = "2026-11-25";
const ipo = (o: Partial<ListedIPOSource>): ListedIPOSource => ({ name: "A Ltd", slug: "a", type: "MAINBOARD", priceBand: "₹95 - 100", listingDate: "2026-11-20", listingPrice: "₹120", ...o });
const SAMPLE = [
  ipo({}),
  ipo({ name: "B SME", slug: "b", type: "NSE SME", priceBand: "50", listingPrice: "45", listingDate: "2025-03-10", issueSize: "₹20 Cr" }),
  ipo({ name: "C Ltd", slug: "c", listingPrice: "", listingDate: "2024-01-05" }),
  ipo({ name: "D Ltd", slug: "d", listingDate: "2026-11-28", listingPrice: "" }), // scheduled
  ipo({ name: "E Ltd", slug: "e", listingDate: "", openDate: "", closeDate: "" }), // not listed
  ipo({ name: "F Ltd", slug: "f", listingDate: "05 Oct", listingPrice: "110", priceBand: "100" }), // no year stored
  ipo({ name: "G Ltd", slug: "g", listingDate: TODAY, listingPrice: "100", priceBand: "100" }),
];

test("rows come only from listed records, newest first, with real values or null", () => {
  const rows = buildListedRows(SAMPLE, TODAY);
  assert.deepEqual(rows.map((r) => r.slug).slice(0, 4), ["d", "g", "a", "b"]);
  assert.ok(!rows.some((r) => r.slug === "e"), "records without a listing are excluded");
  const a = rows.find((r) => r.slug === "a")!;
  assert.deepEqual([a.issuePrice, a.listingPrice, a.gain, a.year, a.category, a.scheduled], [100, 120, 20, 2026, "MAINBOARD", false]);
  const b = rows.find((r) => r.slug === "b")!;
  assert.deepEqual([b.category, b.typeLabel, b.issueSize, b.gain], ["SME", "NSE SME", "₹20 Cr", -10]);
  assert.equal(rows.find((r) => r.slug === "c")!.gain, null, "no listing price → no gain");
  assert.equal(rows.find((r) => r.slug === "d")!.scheduled, true);
  const f = rows.find((r) => r.slug === "f")!;
  assert.deepEqual([f.year, f.listingDate, f.listingDateText], [null, null, "05 Oct"], "a date stored without a year is not given one");
});

test("summary and archive are calculated from the rows (scheduled listings excluded)", () => {
  const rows = buildListedRows(SAMPLE, TODAY);
  const s = summarizeListed(rows);
  assert.deepEqual({ ...s, averageGain: Number(s.averageGain!.toFixed(4)) }, { listed: 5, withGain: 4, awaitingPrice: 1, averageGain: Number(((20 - 10 + 10 + 0) / 4).toFixed(4)), gainers: 2, losers: 1, mainboard: 4, sme: 1 });
  assert.deepEqual(yearArchive(rows), { years: [{ year: 2026, count: 2 }, { year: 2025, count: 1 }, { year: 2024, count: 1 }], undated: 1 });
  assert.deepEqual(summarizeListed([]), { listed: 0, withGain: 0, awaitingPrice: 0, averageGain: null, gainers: 0, losers: 0, mainboard: 0, sme: 0 }, "no data → no invented average");
});

test("filters: type, year, listing today and company search", () => {
  const rows = buildListedRows(SAMPLE, TODAY);
  const slugs = (f: Parameters<typeof filterListed>[1]) => filterListed(rows, f, TODAY).map((r) => r.slug);
  assert.deepEqual(slugs({ type: "SME", year: "ALL", query: "" }), ["b"]);
  assert.deepEqual(slugs({ type: "ALL", year: 2024, query: "" }), ["c"]);
  assert.deepEqual(slugs({ type: "ALL", year: "TODAY", query: "" }), ["g"]);
  assert.deepEqual(slugs({ type: "MAINBOARD", year: 2026, query: "a l" }), ["a"]);
});

test("listing price awaited: never a gainer or loser; equal-to-issue prices are flagged, not changed", () => {
  const rows = buildListedRows([
    ipo({ slug: "p1", listingPrice: "" }), // listed, price missing
    ipo({ slug: "p2", listingPrice: "N/A" }),
    ipo({ slug: "p3", listingPrice: "₹100", priceBand: "95 - 100" }), // equals issue price
    ipo({ slug: "p4", listingPrice: "₹130" }),
    ipo({ slug: "p5", listingPrice: "", listingDate: "2026-11-30" }), // scheduled, not awaited
  ], TODAY);
  const by = (s: string) => rows.find((r) => r.slug === s)!;
  assert.deepEqual([by("p1").awaitingPrice, by("p1").gain, by("p2").awaitingPrice], [true, null, true]);
  assert.deepEqual([by("p3").priceEqualsIssue, by("p3").gain, by("p3").listingPrice], [true, 0, 100], "flag only; value kept");
  assert.equal(by("p5").awaitingPrice, false, "scheduled listings are not 'awaited'");
  const s = summarizeListed(rows);
  assert.deepEqual([s.listed, s.awaitingPrice, s.withGain, s.gainers, s.losers], [4, 2, 2, 1, 0], "missing prices excluded from gain statistics");
});

test("stored listingGain (GMP-derived) is never used for the listing gain", () => {
  const [row] = buildListedRows([{ ...ipo({ listingPrice: "" }), listingGain: "+35%" } as never], TODAY);
  assert.equal(row.gain, null);
  assert.equal(row.awaitingPrice, true);
});
