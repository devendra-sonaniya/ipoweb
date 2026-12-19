import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { ipoTypeLabel, searchIPOsByName } from "@/lib/adminIPOSearch";

const records = [
  { name: "Supreme Power Ltd" }, { name: "Sunrise Foods SME" }, { name: "Shree Krishna Paper Mills" },
  { name: "Krishna Defence Ltd" }, { name: "Acme Solutions" }, { name: "Oravel Stays Limited (OYO)" }, { name: "supertech EV" },
];
const names = (q: string) => searchIPOsByName(records, q).map((r) => r.name);

test("IPO search: starting letters match the start of the name (case-insensitive)", () => {
  assert.deepEqual(names("S"), ["Shree Krishna Paper Mills", "Sunrise Foods SME", "supertech EV", "Supreme Power Ltd"]);
  assert.deepEqual(names("sup"), ["supertech EV", "Supreme Power Ltd"]);
  assert.deepEqual(names("  SUP  "), ["supertech EV", "Supreme Power Ltd"], "spaces and case ignored");
  assert.ok(!names("S").includes("Acme Solutions"), "one letter never matches the middle of a name");
});

test("IPO search: partial names of 3+ characters also match a word inside the name; name-start matches first", () => {
  assert.deepEqual(names("Krishna"), ["Krishna Defence Ltd", "Shree Krishna Paper Mills"]);
  assert.deepEqual(names("oyo"), ["Oravel Stays Limited (OYO)"]);
  assert.deepEqual(names("Krishna Paper"), ["Shree Krishna Paper Mills"]);
});

test("IPO search: empty query returns nothing; no match returns an empty list (shown as No IPO Found)", () => {
  assert.deepEqual(names(""), []);
  assert.deepEqual(names("   "), []);
  assert.deepEqual(names("Zebra"), []);
});

test("IPO type label: Mainboard / SME (all SME variants)", () => {
  assert.deepEqual(["MAINBOARD", "SME", "NSE SME", "bse sme", "", undefined].map(ipoTypeLabel), ["Mainboard", "SME", "SME", "SME", "--", "--"]);
});

const page = fs.readFileSync("app/admin/page.tsx", "utf8");

test("Admin page: search runs only from the Search button, never while typing", () => {
  assert.equal((page.match(/searchIPOsByName\(/g) || []).length, 1, "one search call");
  const runSearch = page.slice(page.indexOf("function runSearch()"), page.indexOf("}", page.indexOf("function runSearch()")));
  assert.match(runSearch, /searchIPOsByName\(ipos, searchText\)/, "searches the IPO list loaded from /api/ipos");
  assert.deepEqual([...page.matchAll(/runSearch\b/g)].length, 2, "defined once, used once");
  assert.match(page, /onClick=\{runSearch\}[^>]*>\s*Search\s*</, "used only by the Search button");
  assert.match(page, /onChange=\{\(event\) => setSearchText\(event\.target\.value\)\}/, "typing only updates the text");
  assert.match(page, /No IPO Found/);
  assert.match(page, /onClick=\{\(\) => editIPO\(ipo\)\}[^>]*>Edit \/ Update</, "results open the existing edit flow");
});

test("Admin page: + New IPO opens the hidden form with Quick Paste at the top; JSON import removed", () => {
  assert.match(page, /const \[showForm, setShowForm\] = useState\(false\)/, "form hidden initially");
  assert.match(page, /onClick=\{openNewIPO\}[^>]*>\s*\+ New IPO\s*</);
  assert.match(page, /\{showForm && \(\s*<form\s+id="ipo-form"/, "form rendered only after New IPO / Edit");
  const form = page.slice(page.indexOf('id="ipo-form"'), page.indexOf("</form>"));
  assert.ok(form.indexOf("<IPOQuickPaste") > 0 && form.indexOf("<IPOQuickPaste") < form.indexOf('adminSection("Basic IPO Information")'), "Quick Paste is the first block of the form");
  assert.doesNotMatch(form, /<details|<summary/, "one continuous form, no accordions");
  assert.doesNotMatch(page, /JSON import|parseIPODraft|saveImportedIPO|IPOAIImporter|IPOWEB AI/, "removed features have no remnants");
});

test("Admin page: save uses the existing API (POST new, PUT update) and the server blocks duplicate IPOs", () => {
  assert.match(page, /adminFetch\("\/api\/ipos", \{\s*method: editingName \? "PUT" : "POST"/);
  const route = fs.readFileSync("app/api/ipos/route.ts", "utf8");
  assert.match(route, /An IPO with this name already exists\./);
  assert.match(route, /An IPO with this slug already exists\./);
});
