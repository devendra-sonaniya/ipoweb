import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSubscriptionRows, filterSubscriptions, formatMultiple, parseMultiple, summarizeSubscriptions, type SubscriptionSource } from "@/lib/subscriptionView";

const TODAY = "2026-11-25";
const today = new Date(`${TODAY}T00:00:00`);
const ipo = (o: Partial<SubscriptionSource>): SubscriptionSource => ({ name: "A Ltd", slug: "a", type: "MAINBOARD", openDate: "2026-11-24", closeDate: "2026-11-26", listingDate: "2026-12-01", ...o });

test("multiples: real values parsed, text and blanks are 'not reported' (never 0x)", () => {
  assert.equal(parseMultiple("45.20x"), 45.2);
  assert.equal(parseMultiple("120 times"), 120);
  assert.equal(parseMultiple("2.4548"), 2.4548);
  assert.equal(parseMultiple("1,234.5x"), 1234.5);
  for (const v of ["", "--", "N/A", "Not Yet Open", "awaited", "about 3x", undefined]) assert.equal(parseMultiple(v), null, String(v));
  assert.equal(parseMultiple("0x"), 0, "a reported 0 stays 0");
  assert.equal(formatMultiple(2.4548), "2.45x");
  assert.equal(formatMultiple(null), null);
});

const SAMPLE = [
  ipo({ name: "Open One", slug: "o1", subscription: "3.5x", retailSubscription: "5.1x", qibSubscription: "0.4x", subscriptionScope: "NSE_ONLY", subscriptionSource: "NSE", subscriptionUpdatedAt: new Date("2026-11-25T06:30:00Z") }),
  ipo({ name: "Open SME", slug: "o2", type: "NSE SME", closeDate: "2026-11-25", subscription: "12x", retailSubscription: "Not Yet Open", lastUpdated: "2026-11-24" }),
  ipo({ name: "Soon Ltd", slug: "u1", openDate: "2026-11-30", closeDate: "2026-12-02", listingDate: "2026-12-05" }),
  ipo({ name: "Closed Ltd", slug: "c1", openDate: "2026-11-18", closeDate: "2026-11-20", listingDate: "2026-11-26", subscription: "80x", retailSubscription: "40x" }),
  ipo({ name: "Listed Old", slug: "l1", openDate: "2026-09-01", closeDate: "2026-09-03", listingDate: "2026-09-08", subscription: "200x", retailSubscription: "150x" }),
  ipo({ name: "Closed No Data", slug: "c2", openDate: "2026-11-10", closeDate: "2026-11-12", listingDate: "2026-11-17" }),
];

test("rows: open + upcoming always, closed/listed only with data; ordered open → upcoming → recently closed", () => {
  const rows = buildSubscriptionRows(SAMPLE, today);
  assert.deepEqual(rows.map((r) => [r.slug, r.status]), [["o2", "OPEN"], ["o1", "OPEN"], ["u1", "UPCOMING"], ["c1", "CLOSED"], ["l1", "LISTED"]]);
  const o1 = rows.find((r) => r.slug === "o1")!;
  assert.deepEqual([o1.overall, o1.retail, o1.qib, o1.nii, o1.nseOnly, o1.source], [3.5, 5.1, 0.4, null, true, "NSE"]);
  assert.match(o1.updatedLabel!, /25 Nov.*12:00.*IST/i, "NSE sync time shown in IST");
  assert.equal(rows.find((r) => r.slug === "o2")!.retail, null, "'Not Yet Open' is not a number");
  assert.equal(rows.find((r) => r.slug === "o2")!.updatedLabel, "24 NOV", "admin last-updated date used when there is no sync time");
  assert.equal(rows.find((r) => r.slug === "u1")!.overall, null);
});

test("summary uses only real data: open now + IPOs closed in the last 14 days", () => {
  const s = summarizeSubscriptions(buildSubscriptionRows(SAMPLE, today), TODAY);
  assert.equal(s.open, 2);
  assert.equal(s.recentlyClosed, 1, "Listed Old closed in September, outside the window");
  assert.equal(s.topOverall?.slug, "c1", "80x beats 12x and 3.5x; 200x is too old");
  assert.equal(s.topRetail?.slug, "c1");
  const none = summarizeSubscriptions([], TODAY);
  assert.deepEqual([none.open, none.recentlyClosed, none.topOverall, none.topRetail], [0, 0, null, null]);
});

test("filters: type, status (Closed includes listed) and search", () => {
  const rows = buildSubscriptionRows(SAMPLE, today);
  const slugs = (f: Parameters<typeof filterSubscriptions>[1]) => filterSubscriptions(rows, f).map((r) => r.slug);
  assert.deepEqual(slugs({ type: "SME", status: "ALL", query: "" }), ["o2"]);
  assert.deepEqual(slugs({ type: "ALL", status: "CLOSED", query: "" }), ["c1", "l1"]);
  assert.deepEqual(slugs({ type: "ALL", status: "UPCOMING", query: "" }), ["u1"]);
  assert.deepEqual(slugs({ type: "MAINBOARD", status: "OPEN", query: "one" }), ["o1"]);
});

test("a stored 0 is not reported after bidding closes, but a real 0 is kept while open", () => {
  const rows = buildSubscriptionRows([
    ipo({ name: "Closed SME", slug: "z1", type: "SME", openDate: "2026-11-18", closeDate: "2026-11-20", listingDate: "2026-11-26", subscription: "11.1x", qibSubscription: "0" }),
    ipo({ name: "Open Day1", slug: "z2", qibSubscription: "0.00x", subscription: "0.4x" }),
  ], today);
  assert.equal(rows.find((r) => r.slug === "z1")!.qib, null);
  assert.equal(rows.find((r) => r.slug === "z2")!.qib, 0);
});
