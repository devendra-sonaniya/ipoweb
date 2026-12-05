import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { selectClosingToday, scopeOf, type ClosingSource } from "@/lib/closingToday";
import { stripSubscriptionMeta, subscriptionMetadataForUpdate } from "@/lib/subscriptionMeta";

const NOW = new Date("2026-12-03T06:00:00Z"); // 11:30 IST, 3 Dec
const ipo = (o: Partial<ClosingSource>): ClosingSource => ({ name: "Acme Ltd", slug: "acme", type: "MAINBOARD", status: "OPEN", priceBand: "₹145 - 151", openDate: "2026-12-01", closeDate: "2026-12-03", listingDate: "2026-12-08", ...o });

test("only IPOs closing today (IST) and open by their dates; Mainboard and SME", () => {
  const rows = selectClosingToday([
    ipo({}),
    ipo({ name: "Small SME", slug: "sme", type: "NSE SME" }),
    ipo({ name: "Closes Tomorrow", slug: "t", closeDate: "2026-12-04" }),
    ipo({ name: "Closed Yesterday", slug: "y", closeDate: "2026-12-02" }),
    ipo({ name: "Upcoming", slug: "u", openDate: "2026-12-05", closeDate: "2026-12-09" }),
  ], NOW);
  assert.deepEqual(rows.map((r) => [r.slug, r.category]), [["acme", "MAINBOARD"], ["sme", "SME"]]);
  // 23:00 IST on 2 Dec is still "yesterday" in India even if UTC says otherwise.
  assert.deepEqual(selectClosingToday([ipo({ closeDate: "2026-12-02" })], new Date("2026-12-02T17:30:00Z")).map((r) => r.slug), ["acme"]);
});

test("GMP in ₹ and % of the upper price band; missing values stay null", () => {
  const [r] = selectClosingToday([ipo({ gmp: "₹32" })], NOW);
  assert.equal(r.gmp, 32);
  assert.equal(r.gmpPercent!.toFixed(2), "21.19", "32 / 151 × 100");
  const [neg] = selectClosingToday([ipo({ gmp: "-5" })], NOW);
  assert.equal(neg.gmp, -5);
  const [none] = selectClosingToday([ipo({ gmp: "" })], NOW);
  assert.deepEqual([none.gmp, none.gmpPercent], [null, null]);
});

test("subscription: actual values only, '—' for missing, scope, stale and unavailable states", () => {
  const [fresh] = selectClosingToday([ipo({ subscription: "18.42x", qibSubscription: "22.10x", niiSubscription: "", retailSubscription: "Not Yet Open", subscriptionScope: "NSE_ONLY", subscriptionSource: "NSE", subscriptionUpdatedAt: new Date("2026-12-03T05:30:00Z") })], NOW);
  assert.deepEqual([fresh.total, fresh.qib, fresh.nii, fresh.retail], [18.42, 22.1, null, null], "never zero-filled");
  assert.deepEqual([fresh.scope, fresh.source, fresh.stale, fresh.unavailable], ["NSE_ONLY", "NSE", false, false]);
  const [old] = selectClosingToday([ipo({ subscription: "5x", subscriptionUpdatedAt: new Date("2026-12-02T09:00:00Z") })], NOW);
  assert.equal(old.stale, true, "not updated today");
  const [noTime] = selectClosingToday([ipo({ subscription: "5x" })], NOW);
  assert.equal(noTime.stale, true);
  const [empty] = selectClosingToday([ipo({})], NOW);
  assert.deepEqual([empty.unavailable, empty.stale], [true, false]);
  assert.deepEqual(["NSE_ONLY", "combined", "", undefined].map(scopeOf), ["NSE_ONLY", "COMBINED", "UNSPECIFIED", "UNSPECIFIED"]);
});

test("section renders compact rows and is hidden when nothing closes today", async () => {
  const { ClosingTodayIPOs } = await import("@/app/components/home/ClosingTodayIPOs");
  assert.equal(renderToStaticMarkup(ClosingTodayIPOs({ rows: [] }) ?? <></>), "", "hidden");
  const rows = selectClosingToday([
    ipo({ gmp: "₹32", subscription: "18.42x", qibSubscription: "22.10x", niiSubscription: "15.30x", retailSubscription: "8.45x", subscriptionScope: "NSE_ONLY", subscriptionUpdatedAt: new Date("2026-12-03T05:30:00Z") }),
    ipo({ name: "Bare SME", slug: "bare", type: "SME", gmp: "0" }),
  ], NOW);
  const html = renderToStaticMarkup(ClosingTodayIPOs({ rows })!);
  assert.match(html, /Today Closing IPOs/);
  assert.match(html, /GMP ₹32<span[^>]*>\(\+21\.19%\)/);
  assert.match(html, /TOTAL:<\/dt><dd[^>]*>18\.42x/); assert.match(html, /QIB:<\/dt><dd[^>]*>22\.10x/);
  assert.match(html, /NII:<\/dt><dd[^>]*>15\.30x/); assert.match(html, /RETAIL:<\/dt><dd[^>]*>8\.45x/);
  assert.match(html, /NSE only/); assert.match(html, /Updated 03 Dec, 11:00 am IST/i);
  assert.match(html, /Bare SME[\s\S]*Subscription data unavailable/);
  assert.match(html, /text-slate-400">GMP ₹0/, "zero GMP is neutral");
  assert.match(html, /href="\/ipo\/acme"/);
});

test("admin saves keep subscription provenance unless the admin changed the figures", () => {
  const existing = { subscription: "18.42x", qibSubscription: "22.10x", subscriptionUpdatedAt: new Date("2026-12-03T05:30:00Z"), subscriptionScope: "NSE_ONLY", subscriptionSourceUrl: "https://example/nse", dataSources: { subscription: { kind: "FACT", source: "https://example/nse" }, other: { kind: "X" } } };
  const now = new Date("2026-12-03T07:00:00Z");
  const same = subscriptionMetadataForUpdate(existing, { subscription: " 18.42x ", qibSubscription: "22.10x" }, now);
  assert.deepEqual(same, { subscriptionUpdatedAt: existing.subscriptionUpdatedAt, subscriptionScope: "NSE_ONLY", subscriptionSourceUrl: "https://example/nse", dataSources: existing.dataSources }, "unchanged figures → metadata preserved");
  const changed = subscriptionMetadataForUpdate(existing, { subscription: "20.00x", qibSubscription: "22.10x" }, now);
  assert.equal(changed.subscriptionUpdatedAt, now);
  assert.equal(changed.subscriptionScope, undefined, "NSE-only scope no longer claimed for admin figures");
  assert.deepEqual(changed.dataSources, { subscription: { kind: "ADMIN", source: "IPOWEB admin update" }, other: { kind: "X" } });
  assert.deepEqual(stripSubscriptionMeta({ name: "A", subscriptionScope: "FAKE", subscriptionUpdatedAt: "x", dataSources: {} }), { name: "A" }, "clients cannot set provenance");
});
