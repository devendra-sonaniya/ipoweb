import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanISIN, isValidISIN, mergeISIN, parseISINInput } from "@/lib/isin";
import { parseIPOQuickPaste } from "@/lib/ipoQuickPaste";
import { IPO_IMPORT_FIELD_SET } from "@/lib/ipoImportFields";
import { selectTodaysListings } from "@/lib/todaysListings";
import { resolveInstrument } from "@/lib/growwSymbolMatch";

test("ISIN validation: format, check digit, normalisation", () => {
  assert.equal(cleanISIN("  ine101p 01016 "), "INE101P01016");
  assert.equal(isValidISIN("INE101P01016"), true);
  assert.equal(isValidISIN("US0378331005"), true, "non-Indian ISINs are valid ISINs too");
  for (const bad of ["INE101P01017", "INE101P0101", "INE101P010160", "1NE101P01016", "INE-101P01016x", ""]) assert.equal(isValidISIN(bad), false, bad);
  assert.equal(parseISINInput(" ine101p01016 "), "INE101P01016");
  assert.equal(parseISINInput("   "), "EMPTY");
  assert.equal(parseISINInput("NOT-AN-ISIN"), "INVALID");
});

test("existing valid ISIN is never erased by empty input; a valid new one replaces it", () => {
  assert.equal(mergeISIN("INE101P01016", ""), "INE101P01016");
  assert.equal(mergeISIN("INE101P01016", undefined), "INE101P01016", "PUT payload without isin keeps the stored value");
  assert.equal(mergeISIN("INE101P01016", "garbage"), "INE101P01016", "(the API rejects invalid input before this)");
  assert.equal(mergeISIN("INE101P01016", "INE002A01018"), "INE002A01018");
  assert.equal(mergeISIN(undefined, ""), undefined, "records without ISIN stay without one");
});

test("Quick Paste extracts ISIN from label, dash and table formats; rejects malformed values", () => {
  assert.equal(parseIPOQuickPaste("IPO Name: X Ltd\nISIN: ine101p01016 ").values.isin, "INE101P01016");
  assert.equal(parseIPOQuickPaste("IPO Name: X Ltd\nISIN - INE101P01016").values.isin, "INE101P01016");
  assert.equal(parseIPOQuickPaste("IPO Name: X Ltd\n| IPO Details | |\n|---|---|\n| ISIN | INE101P01016 |").values.isin, "INE101P01016");
  const bad = parseIPOQuickPaste("IPO Name: X Ltd\nISIN: INE101P01017");
  assert.equal(bad.values.isin, undefined);
  assert.match(bad.errors.find((e) => e.field === "isin")!.message, /not a valid ISIN/);
  assert.ok(!parseIPOQuickPaste("IPO Name: X Ltd\nISIN: INE101P01016").unsupported.some((u) => /isin/i.test(u.label)), "ISIN is no longer reported as unsupported");
  assert.equal(parseIPOQuickPaste("IPO Name: Crystal Crop Protection Limited").values.isin, undefined, "never inferred from the name");
});

test("isin is on the API allowlist (saved and returned by the existing import/update flow)", () => {
  assert.ok(IPO_IMPORT_FIELD_SET.has("isin"));
});

test("a parsed ISIN reaches the Groww resolver and beats a misspelt name; records without ISIN still work", () => {
  const isin = parseIPOQuickPaste("IPO Name: X\nISIN: INE101P01016").values.isin!;
  const today = "2026-11-26";
  const [listing] = selectTodaysListings([{ name: "CRYSTAL CROOP PROTECTION", slug: "c", priceBand: "₹272", listingDate: today, listingExchange: "NSE, BSE", isin }], today);
  assert.equal(listing.isin, "INE101P01016");
  const rows = [{ exchange: "NSE" as const, tradingSymbol: "CRYSTALCP", name: "Crystal Crop Protect", isin: "INE101P01016" }];
  assert.deepEqual(resolveInstrument({ name: listing.name, exchanges: listing.exchanges, isin: listing.isin }, rows)?.tradingSymbol, "CRYSTALCP");
  const [noIsin] = selectTodaysListings([{ name: "Vedant Poly Fabs", slug: "v", listingDate: today }], today);
  assert.equal(noIsin.isin, null);
  assert.equal(resolveInstrument({ name: noIsin.name, exchanges: noIsin.exchanges, isin: noIsin.isin }, [{ exchange: "NSE", tradingSymbol: "VPFL", name: "Vedant Poly Fabs", isin: "INE0VPF01011" }])?.via, "NAME");
});
