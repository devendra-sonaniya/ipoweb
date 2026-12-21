import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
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

test("section: one bordered table, red header, headings once, category-coloured names, pink RETAIL, no GMP or badges", async () => {
  const { ClosingTodayIPOs } = await import("@/app/components/home/ClosingTodayIPOs");
  assert.equal(renderToStaticMarkup(ClosingTodayIPOs({ rows: [] }) ?? <></>), "", "hidden");
  const rows = selectClosingToday([
    ipo({ gmp: "₹32", issueSize: "₹306.72 Cr", subscription: "4.53x", qibSubscription: "10.71x", niiSubscription: "2.36x", retailSubscription: "1.94x", subscriptionScope: "NSE_ONLY", subscriptionSource: "NSE", subscriptionUpdatedAt: new Date("2026-12-03T05:30:00Z") }),
    ipo({ name: "Bare SME", slug: "bare", type: "SME", gmp: "0" }),
  ], NOW);
  const html = renderToStaticMarkup(ClosingTodayIPOs({ rows })!);
  const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  assert.equal((html.match(/<table/g) || []).length, 1, "one table in one container");
  assert.match(html, /<div class="[^"]*rounded-lg border border-slate-700[^"]*"><h2 id="closing-today" class="[^"]*bg-red-600[^"]*text-\[#fff\][^"]*">Today Closing IPOs<\/h2>/, "red strip at the top of the bordered container");
  assert.equal(text(html.slice(html.indexOf("<thead"), html.indexOf("</thead>"))), "IPO Name QIB NII RETAIL TOTAL");
  for (const label of ["QIB", "NII", "RETAIL", "TOTAL"]) assert.equal((html.match(new RegExp(`>${label}<`, "g")) || []).length, 1, `${label} heading once`);
  for (const [label, tone] of [["QIB", "blue-400"], ["NII", "purple-400"], ["RETAIL", "pink-400"], ["TOTAL", "green-500"]]) assert.match(html, new RegExp(`<th scope="col" class="[^"]*text-${tone}">${label}</th>`));
  assert.doesNotMatch(html, /orange/, "RETAIL is pink, not orange");
  const row = (name: string) => html.slice(html.lastIndexOf("<tr>", html.indexOf(`>${name}<`)), html.indexOf("</tr>", html.indexOf(`>${name}<`)));
  assert.match(row("Acme Ltd"), /<a [^>]*class="[^"]*text-sky-400[^"]*" href="\/ipo\/acme">Acme Ltd<\/a>/, "Mainboard colour");
  assert.match(row("Bare SME"), /<a [^>]*class="[^"]*text-yellow-400[^"]*" href="\/ipo\/bare">Bare SME<\/a>/, "SME colour");
  assert.equal(text(row("Acme Ltd")), "Acme Ltd ₹145 - 151 · ₹306.72 Cr 10.71x 2.36x 1.94x 4.53x", "two lines, no update time or source");
  assert.doesNotMatch(html, /Updated|NSE only|not updated today/, "no per-IPO metadata on the homepage");
  assert.match(row("Acme Ltd"), /text-pink-400">1\.94x</);
  assert.equal(text(row("Bare SME")), "Bare SME ₹145 - 151 · — — — — —", "missing values are dashes");
  assert.doesNotMatch(html, /GMP|grey-market/i, "no GMP");
  assert.doesNotMatch(html, />\s*(?:MAINBOARD|SME|Mainboard)\s*</, "no type badges");
  assert.match(html, /<table class="w-full table-fixed/, "fixed columns fit the width (no horizontal scrolling)");
  assert.match(html, /<colgroup><col class="w-\[30%\] sm:w-72"\/>(?:<col class="w-\[17\.5%\] sm:w-24"\/>){4}<col\/><\/colgroup>/, "phones 30% + 4 × 17.5%; wider screens compact columns right after the name; one column set for header and rows");
  assert.equal((html.match(/<td class="whitespace-nowrap/g) || []).length, 8, "4 value cells per row (2 rows)");
  assert.match(html, /<th scope="col" class="[^"]*text-right[^"]*text-pink-400">RETAIL<\/th>/, "heading right-aligned above its value");
  assert.match(row("Acme Ltd"), /text-right[^"]*text-pink-400">1\.94x</);
  const homeTable = fs.readFileSync("app/HomeClient.tsx", "utf8");
  assert.ok(homeTable.includes('className="mx-auto max-w-[1500px] px-5 py-6 max-md:px-3 max-md:py-5"') && homeTable.includes('className="xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(280px,25%)] xl:items-start xl:gap-6"'), "reference: homepage IPO table container");
  assert.match(html, /<div class="mx-auto max-w-\[1500px\] px-5 py-1\.5 max-md:px-3"><div class="xl:grid xl:grid-cols-\[minmax\(0,1fr\)_minmax\(280px,25%\)\] xl:gap-6"><div class="min-w-0 overflow-hidden rounded-lg border/, "same container width, left column and alignment as the IPO table");
  assert.doesNotMatch(html, /justify-between|max-w-xl/, "subscription columns are not pushed right; no separate width");
  assert.doesNotMatch(html, /overflow-x-auto|min-w-\[/, "no horizontal scroller or minimum width");
  assert.match(html, /<h2 id="closing-today" class="[^"]*py-1\.5[^"]*leading-4/, "≈28px red strip (16px line + 12px padding)");
  assert.match(row("Acme Ltd"), /class="[^"]*block truncate[^"]*text-xs[^"]*leading-4[^"]*"[^>]*>Acme Ltd/, "long names truncate instead of wrapping");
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
