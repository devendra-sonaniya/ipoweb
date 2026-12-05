import { test } from "node:test";
import assert from "node:assert/strict";
import { buildHealthReport, type HealthSource } from "@/lib/ipoDataHealth";

const today = new Date("2026-11-26T00:00:00");
const ipo = (o: Partial<HealthSource>): HealthSource => ({ name: "A", slug: "a", type: "SME", status: "LISTED", priceBand: "₹95 - 100", openDate: "2026-11-01", closeDate: "2026-11-03", listingDate: "2026-11-06", listingPrice: "₹120", ...o });

test("data health report lists each issue for review without changing records", () => {
  const input = [
    ipo({ name: "Missing Price", slug: "m", listingPrice: "", status: "CLOSED" }),
    ipo({ name: "Today Listing", slug: "t", listingDate: "2026-11-26", closeDate: "2026-11-21", listingPrice: "" }),
    ipo({ name: "Equal Price", slug: "e", listingPrice: "100" }),
    ipo({ name: "No Year", slug: "y", listingDate: "05 Oct" }),
    ipo({ name: "Empty Date", slug: "d", listingDate: "", listingPrice: "₹110" }),
    ipo({ name: "Fine", slug: "f" }),
    ipo({ name: "Upcoming", slug: "u", status: "UPCOMING", openDate: "2026-12-01", closeDate: "2026-12-03", listingDate: "2026-12-08", listingPrice: "" }),
  ];
  const snapshot = JSON.stringify(input);
  const r = buildHealthReport(input, today);
  const names = (k: keyof typeof r) => r[k].map((i) => i.name);
  assert.deepEqual(names("missingListingPrice"), ["Today Listing", "Missing Price"]);
  assert.deepEqual(names("priceEqualsIssue"), ["Equal Price"]);
  assert.deepEqual(names("listingDateWithoutYear"), ["No Year"]);
  assert.deepEqual(names("incompleteListingDate"), ["Empty Date"]);
  assert.deepEqual(names("staleStatus"), ["Missing Price"], "stored CLOSED but dates say LISTED");
  assert.equal(JSON.stringify(input), snapshot, "input records are not modified");
  assert.ok(!names("missingListingPrice").includes("Upcoming"));
});
