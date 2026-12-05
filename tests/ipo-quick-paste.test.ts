import { test } from "node:test";
import assert from "node:assert/strict";
import { parseIPOQuickPaste, toISODate, QUICK_PASTE_FIELDS, QUICK_PASTE_EXCLUDED_FIELDS } from "@/lib/ipoQuickPaste";

// Fictional sample (test data only, not a real IPO).
const SAMPLE = `Some chat text before the block.
[IPOWEB IPO]
**IPO Name:** Acme Precision Tools Limited
IPO Type: Mainboard IPO
Status: Upcoming
Exchange:
NSE, BSE
Issue Type: Book Built Issue
Price Band: ₹95 to ₹100 per share
Face Value: ₹10 per share
Lot Size: 150 Shares
Minimum Investment: ₹15,000
Issue Size (₹ Cr): 410.50
Fresh Issue: ₹300 Cr
Offer for Sale: ₹110.50 Cr
GMP: ₹25
Listing Gain: 25%

## Important Dates
Open Date: 24 Nov 2026
Close Date: Thursday, 26 November 2026
Allotment Date: 27-11-2026
Refund Date: Nov 30, 2026
Demat Credit Date: 2026-11-30
Listing Date: 1st Dec 2026

## Lot Size
| Application | Lots | Shares | Amount |
|---|---|---|---|
| Retail (Min) | 1 | 150 | ₹15,000 |
| Retail (Max) | 13 | 1,950 | ₹1,95,000 |
| S-HNI (Min) | 14 | 2,100 | ₹2,10,000 |
| B-HNI (Min) | 67 | 10,050 | ₹10,05,000 |

## Reservation
| Category | Shares Offered |
|---|---|
| QIB | 50% |
| NII | 15% |
| Retail | 35% |

## Subscription Status (Day 3)
| Category | Subscription (x) |
|---|---|
| QIB | 120.5x |
| NII | 80.2x |
| Retail | 15.1x |
| Employee | 4.0x |
| Total | 55.6x |

## Financials (₹ in Crore)
| Period | Revenue | PAT | Total Assets |
|---|---|---|---|
| FY2024 | 500.10 | 40.20 | 610.00 |
| FY2025 | 620.40 | 55.80 | 700.30 |
| FY2026 | 760.00 | 71.25 | 820.75 |
| FY2023 | 400.00 | 30.00 | 500.00 |
Revenue grew steadily over three years.

## Key Ratios
Market Cap: ₹1,800 Cr
EPS: ₹7.12
P/E Ratio: 14.0x
P/B Ratio: 2.1x
ROE: 18.5%
ROCE: 21.2%
RONW: 17.9%
PAT Margin: 9.4%
EBITDA Margin: 15.2%
Debt to Equity: 0.35
Pre IPO Promoter Holding: 92.00%
Post IPO Promoter Holding: 68.50%

Company Overview:
Acme makes precision cutting tools.

It serves automotive and aerospace customers.

Business Model: B2B manufacturing with long-term contracts.

Objects of the Issue:
1. Repayment of borrowings
2. Capital expenditure for a new plant
3. General corporate purposes

## Strengths
- Diversified customer base
- ISO-certified plants
## Risks
- Customer concentration
- Raw material price volatility

Debt Risk: Low
Business Risk: Medium
Valuation: Fair

## Peer Comparison
| Company | Revenue | PAT | EPS | P/E | Market Cap | ROE | RONW | Debt/Equity | Total Assets |
|---|---|---|---|---|---|---|---|---|---|
| Acme Precision Tools Limited (IPO) | 760.00 | 71.25 | 7.12 | 14.0 | 1,800 | 18.5% | 17.9% | 0.35 | 820.75 |
| Alpha Tools Ltd | 1,200 | 90 | 10.5 | 30.2 | 5,400 | 15.0% | 14.2% | 0.20 | 1,400 |
| Beta Engineering Ltd | 900 | 60 | 8.1 | 25.0 | 3,100 | 13.1% | 12.5% | 0.50 | 1,050 |

## Promoters
Promoters: Mr. A and Ms. B

Registrar: KFin Technologies Limited
Lead Managers: Example Capital Ltd, Sample Securities Ltd
DRHP Link: [DRHP](https://www.sebi.gov.in/filings/acme-drhp.pdf)
RHP Link: https://www.sebi.gov.in/filings/acme-rhp.pdf
Allotment Link: https://ipostatus.kfintech.com
Company Address:
Plot 12, Industrial Area,
Pune, Maharashtra
Registrar: Duplicate Registrar Pvt Ltd
[/IPOWEB IPO]`;

test("complete IPOWEB sample maps every section to the existing IPO form fields", () => {
  const r = parseIPOQuickPaste(SAMPLE);
  const v = r.values;
  assert.deepEqual(r.errors, []);
  assert.equal(v.name, "Acme Precision Tools Limited");
  assert.equal(v.type, "MAINBOARD");
  assert.equal(v.status, "UPCOMING");
  assert.equal(v.listingExchange, "NSE, BSE", "multiline value on the next line (ALL-CAPS is not a heading)");
  assert.equal(v.issueType, "Book Built Issue");
  assert.equal(v.priceBand, "₹95 to ₹100 per share", "exact source text preserved");
  assert.equal(v.faceValue, "₹10 per share");
  assert.equal(v.lotSize, "150 Shares");
  assert.equal(v.minimumInvestment, "₹15,000");
  assert.equal(v.issueSize, "410.50 (₹ Cr)", "unit from the label is kept");
  assert.equal(v.freshIssue, "₹300 Cr");
  assert.equal(v.offerForSale, "₹110.50 Cr");
  assert.deepEqual([v.openDate, v.closeDate, v.allotmentDate, v.refundDate, v.dematCreditDate, v.listingDate],
    ["2026-11-24", "2026-11-26", "2026-11-27", "2026-11-30", "2026-11-30", "2026-12-01"]);
  assert.deepEqual([v.retailMinLot, v.retailMinShares, v.retailMinAmount], ["1", "150", "₹15,000"]);
  assert.deepEqual([v.retailMaxLot, v.retailMaxShares, v.retailMaxAmount], ["13", "1,950", "₹1,95,000"]);
  assert.deepEqual([v.sHniLot, v.sHniShares, v.sHniAmount], ["14", "2,100", "₹2,10,000"]);
  assert.deepEqual([v.bHniLot, v.bHniShares, v.bHniAmount], ["67", "10,050", "₹10,05,000"]);
  assert.deepEqual([v.qibReservation, v.niiReservation, v.retailReservation], ["50%", "15%", "35%"]);
  assert.deepEqual([v.qibSubscription, v.niiSubscription, v.retailSubscription, v.employeeSubscription, v.subscription], ["120.5x", "80.2x", "15.1x", "4.0x", "55.6x"]);
  assert.deepEqual([v.revenueFY2024, v.profitFY2025, v.totalAssetsFY2026, v.revenueFY2026], ["500.10 (₹ in Crore)", "55.80 (₹ in Crore)", "820.75 (₹ in Crore)", "760.00 (₹ in Crore)"], "heading unit kept exactly");
  assert.equal(v.financials, "Revenue grew steadily over three years.");
  assert.equal(v.marketCapPostIPO, "₹1,800 Cr");
  assert.deepEqual([v.eps, v.peRatio, v.pbRatio, v.roe, v.roce, v.ronw, v.patMargin, v.ebitdaMargin, v.debtToEquity],
    ["₹7.12", "14.0x", "2.1x", "18.5%", "21.2%", "17.9%", "9.4%", "15.2%", "0.35"]);
  assert.deepEqual([v.prePromoterHolding, v.postPromoterHolding], ["92.00%", "68.50%"]);
  assert.equal(v.companyOverview, "Acme makes precision cutting tools.\n\nIt serves automotive and aerospace customers.", "multiline block with paragraph break");
  assert.equal(v.businessModel, "B2B manufacturing with long-term contracts.");
  assert.equal(v.objectsOfIssue, "1. Repayment of borrowings\n2. Capital expenditure for a new plant\n3. General corporate purposes");
  assert.equal(v.strengths, "Diversified customer base\nISO-certified plants");
  assert.equal(v.risks, "Customer concentration\nRaw material price volatility");
  assert.deepEqual([v.debtRisk, v.businessRisk, v.valuation], ["LOW", "MEDIUM", "FAIR"]);
  assert.deepEqual([v.peerRevenue, v.peerPAT, v.peerEPS, v.peerPE, v.peerMarketCap, v.peerROE, v.peerDebtEquity, v.peerTotalAssets],
    ["760.00", "71.25", "7.12", "14.0", "1,800", "18.5%", "0.35", "820.75"]);
  assert.deepEqual([v.peer1Name, v.peer1Revenue, v.peer1PE, v.peer1RONW, v.peer1TotalAssets], ["Alpha Tools Ltd", "1,200", "30.2", "14.2%", "1,400"]);
  assert.deepEqual([v.peer2Name, v.peer2DebtEquity], ["Beta Engineering Ltd", "0.50"]);
  assert.equal(v.peer3Name, undefined);
  assert.equal(v.registrar, undefined, "conflicting duplicates are not auto-picked");
  assert.deepEqual(r.duplicates.find((d) => d.field === "registrar")?.options.map((o) => o.value), ["KFin Technologies Limited", "Duplicate Registrar Pvt Ltd"]);
  assert.ok(r.duplicates.find((d) => d.field === "registrar")!.options.every((o) => o.line > 0), "both line numbers shown");
  assert.equal(v.leadManagers, "Example Capital Ltd, Sample Securities Ltd");
  assert.equal(v.drhpLink, "https://www.sebi.gov.in/filings/acme-drhp.pdf", "markdown link resolved");
  assert.equal(v.rhpLink, "https://www.sebi.gov.in/filings/acme-rhp.pdf");
  assert.equal(v.allotmentLink, "https://ipostatus.kfintech.com");
  assert.equal(v.companyAddress, "Plot 12, Industrial Area,\nPune, Maharashtra");

  const u = r.unsupported.map((x) => `${x.label} → ${x.reason}`).join("\n");
  assert.match(u, /GMP → GMP data is not imported/);
  assert.match(u, /Listing Gain → GMP data is not imported/);
  assert.match(u, /FY2023/);
  assert.match(u, /Promoters/);
  for (const excluded of QUICK_PASTE_EXCLUDED_FIELDS) assert.ok(!(excluded in v), `${excluded} never extracted`);
  assert.ok(r.found.length >= 90, `extracted ${r.found.length} fields`);
  assert.equal(r.found.length + r.missing.length + r.duplicates.length, QUICK_PASTE_FIELDS.length);
});

test("every Quick Paste field is an existing IPO admin form field (no new schema fields)", async () => {
  const fs = await import("node:fs");
  const src = fs.readFileSync("app/admin/page.tsx", "utf8");
  const type = src.slice(src.indexOf("type IPOForm = {"), src.indexOf("};", src.indexOf("type IPOForm = {")));
  const formKeys = new Set([...type.matchAll(/(\w+):\s*(?:string|GMPHistoryItem\[\])/g)].map((m) => m[1]));
  for (const field of QUICK_PASTE_FIELDS) assert.ok(formKeys.has(field), `${field} exists in IPOForm`);
  const notCovered = [...formKeys].filter((k) => !QUICK_PASTE_FIELDS.includes(k as never) && !QUICK_PASTE_EXCLUDED_FIELDS.includes(k as never));
  assert.deepEqual(notCovered, [], "every form field is either supported or deliberately excluded (GMP)");
});

test("missing fields, N/A values and missing markers", () => {
  const r = parseIPOQuickPaste("IPO Name: Tiny SME Ltd\nPrice Band: N/A\nRegistrar: --\nOpen Date: TBA");
  assert.deepEqual(r.values, { name: "Tiny SME Ltd" }, "explicitly unavailable values stay empty, never invented");
  assert.ok(r.missing.includes("priceBand") && r.missing.includes("openDate"));
  assert.match(r.info.join(" "), /No \[IPOWEB IPO\] markers found/, "missing markers are informational");
  assert.deepEqual(parseIPOQuickPaste("Price Band: ₹10").errors.map((e) => e.field), ["name"], "IPO Name required");
});

test("invalid values are reported and not filled", () => {
  const r = parseIPOQuickPaste(`[IPOWEB IPO]
IPO Name: Bad Data Ltd
IPO Type: Mega IPO
Status: Soon
Open Date: 31 Feb 2026
Close Date: next week
Lot Size: 12.5 shares
Face Value: ten rupees
DRHP Link: www.example.com/drhp.pdf
Debt Risk: Extreme
[/IPOWEB IPO]`);
  const failed = r.errors.map((e) => e.field).sort();
  assert.deepEqual(failed, ["closeDate", "debtRisk", "drhpLink", "faceValue", "lotSize", "openDate", "status", "type"].sort());
  for (const field of failed) assert.equal(r.values[field as keyof typeof r.values], undefined);
  assert.ok(r.errors.every((e) => typeof e.line === "number"), "errors carry the source line");
});

test("ambiguous labels need a heading; date order is checked; unknown labels reported", () => {
  const r = parseIPOQuickPaste("IPO Name: X Ltd\nQIB: 10x\nOpen Date: 2026-11-26\nClose Date: 2026-11-24\nFavourite Colour: blue");
  assert.equal(r.values.qibSubscription, undefined);
  assert.match(r.unsupported.map((u) => u.reason).join("\n"), /Ambiguous category/);
  assert.match(r.warnings.join("\n"), /closeDate .* is before openDate/);
  assert.ok(r.unsupported.some((u) => u.label === "Favourite Colour" && u.value === "blue"), "unknown labels reported with their value");
  const inSub = parseIPOQuickPaste("IPO Name: X Ltd\nSubscription:\nQIB: 10x\nTotal: 4x");
  assert.deepEqual([inSub.values.qibSubscription, inSub.values.subscription], ["10x", "4x"]);
});

test("metric-by-year financial tables and date formats", () => {
  const r = parseIPOQuickPaste(`IPO Name: Y Ltd
Financials:
| Particulars (₹ Cr) | FY24 | FY25 | FY26 |
|---|---|---|---|
| Revenue | 10 | 20 | 30 |
| Profit After Tax | 1 | 2 | 3 |
| Net Worth | 5 | 6 | 7 |`);
  assert.deepEqual([r.values.revenueFY2024, r.values.revenueFY2026, r.values.profitFY2025], ["10 (₹ Cr)", "30 (₹ Cr)", "2 (₹ Cr)"]);
  assert.ok(r.unsupported.some((u) => u.label === "Net Worth" && /5/.test(u.value)), "unsupported financial rows reported with values");
  assert.equal(toISODate("Mon, Nov 24, 2026"), "2026-11-24");
  assert.equal(toISODate("24/11/2026"), "2026-11-24");
  assert.equal(toISODate("29 Feb 2026"), null, "not a leap year");
});

test("extracted fields are accepted by the IPO API field list; Groww URL follows the server rule", async () => {
  const { IPO_IMPORT_FIELD_SET } = await import("@/lib/ipoImportFields");
  for (const field of QUICK_PASTE_FIELDS) assert.ok(IPO_IMPORT_FIELD_SET.has(field), `${field} is a saved IPO field`);
  assert.equal(parseIPOQuickPaste("IPO Name: Z\nGroww IPO Link: https://groww.in/ipo/z-ltd").values.growwIPOUrl, "https://groww.in/ipo/z-ltd");
  assert.equal(parseIPOQuickPaste("IPO Name: Z\nGroww IPO Link: https://example.com/ipo/z").values.growwIPOUrl, undefined);
});

test("auto-fill never overwrites existing values without confirmation; saved payload keeps extracted values", async () => {
  const { planQuickPasteApply, FIELDS_WITHOUT_FORM_INPUT } = await import("@/app/admin/IPOQuickPaste");
  const defaults = { name: "", type: "MAINBOARD", status: "OPEN", registrar: "", priceBand: "", gmp: "" };
  const values = { name: "Acme Ltd", type: "SME", status: "UPCOMING", registrar: "KFin", priceBand: "₹10" } as const;

  const fresh = planQuickPasteApply(values, { ...defaults, priceBand: "₹9" }, defaults, false);
  assert.deepEqual(fresh.fill, { name: "Acme Ltd", type: "SME", status: "UPCOMING", registrar: "KFin" }, "untouched defaults of a new IPO may be replaced");
  assert.deepEqual(fresh.conflicts.map((c) => [c.field, c.current, c.next]), [["priceBand", "₹9", "₹10"]], "manual value needs confirmation");

  const editing = planQuickPasteApply(values, { ...defaults, name: "Acme Ltd", type: "MAINBOARD" }, defaults, true);
  assert.deepEqual(editing.conflicts.map((c) => c.field).sort(), ["status", "type"], "in edit mode stored values (even default-looking) are protected");
  assert.equal(editing.fill.name, "Acme Ltd", "identical values are not conflicts");

  // The admin page saves Object.keys(initialForm) from form state (gmp/listingGain recomputed separately).
  const form = { ...defaults, ...fresh.fill };
  const saved = Object.fromEntries(Object.keys(defaults).map((k) => [k, form[k as keyof typeof form]]));
  for (const [k, v] of Object.entries(fresh.fill)) assert.equal(saved[k], v);

  // Fields without an input in the admin form are exactly the IPOForm keys the form never renders.
  const fs = await import("node:fs");
  const src = fs.readFileSync("app/admin/page.tsx", "utf8");
  const formJSX = src.slice(src.indexOf("<form\n"));
  const rendered = new Set([...formJSX.matchAll(/admin(?:Field|Textarea|Select)\("(\w+)"/g), ...formJSX.matchAll(/form\.(\w+)/g)].map((m) => m[1]));
  for (const m of formJSX.matchAll(/admin(?:Field|Textarea|Select)\(`\$\{prefix\}(\w+)`/g)) for (const i of [1, 2, 3]) rendered.add(`peer${i}${m[1]}`);
  const unrendered = QUICK_PASTE_FIELDS.filter((f) => !rendered.has(f));
  assert.deepEqual([...unrendered].sort(), [...FIELDS_WITHOUT_FORM_INPUT].sort());
});

test("Quick Paste panel renders with textarea, Extract & Auto Fill and template buttons", async () => {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { createElement } = await import("react");
  const { default: IPOQuickPaste } = await import("@/app/admin/IPOQuickPaste");
  const html = renderToStaticMarkup(createElement(IPOQuickPaste, { form: {}, defaults: {}, editing: false, onApply: () => {}, labelFor: (f: string) => f }));
  assert.match(html, /Quick Paste &amp; Auto Extract/);
  assert.match(html, /<textarea/);
  assert.match(html, /Extract &amp; Auto Fill/);
  assert.match(html, /type="button"[^>]*>Extract/, "never submits the IPO form");
  assert.doesNotMatch(html, /type="submit"/);
});

// Detailed IPO document WITHOUT markers, in the layout of public IPO detail pages (key/value tables,
// tab-separated lines, Title Case headings). Company and figures are placeholders for structure only.
// TODO: replace with the exact Shree Siddhivinayak Greentech Industries input once it is supplied.
const DETAILED = `Sample Greentech Industries Limited IPO Details
IPO Date\tNovember 24, 2026 to November 26, 2026
Listing Date\tTue, Dec 1, 2026
Face Value ₹10 per share
Price Band ₹121 to ₹128 per share
Lot Size 1,000 Shares

| IPO Details | |
|---|---|
| Fresh Issue Amount | 31,20,000 shares (aggregating up to ₹39.94 Cr) |
| Offer for Sale | 9,00,000 shares of ₹10 (aggregating up to ₹11.52 Cr) |
| Total Issue Size | 40,20,000 shares (aggregating up to ₹51.46 Cr) |
| Net Issue | 38,16,000 shares |
| Issue Type | Bookbuilding IPO |
| Listing At | NSE SME |
| Designated Exchange | NSE |
| Share Holding Pre Issue | 1,10,00,000 shares |
| Post Issue Market Capitalization | ₹189.92 Cr |
| GMP | ₹30 |

## IPO Timeline (Tentative Schedule)
| Event | Date |
|---|---|
| Basis of Allotment | Thu, Nov 27, 2026 (Tentative) |
| Initiation of Refunds | Fri, Nov 28, 2026 |
| Credit of Shares to Demat | Fri, Nov 28, 2026 |
| Tentative Listing Date | Tue, Dec 1, 2026 |
| Listing Date | Wed, Dec 2, 2026 |
| Cut-off time for UPI mandate confirmation | 5 PM on Nov 26, 2026 |

## IPO Lot Size
| Application | Lots | Shares | Amount |
|---|---|---|---|
| Individual investors (Min) | 2 | 2,000 | ₹2,56,000 |
| Individual investors (Max) | 2 | 2,000 | ₹2,56,000 |
| S-HNI (Min) | 3 | 3,000 | ₹3,84,000 |
| B-HNI (Min) | 8 | 8,000 | ₹10,24,000 |

Minimum Investment at Lower Band: ₹2,42,000
Minimum Investment at Upper Band: ₹2,56,000

## IPO Reservation
| Investor Category | Shares Offered |
|---|---|
| QIB Shares Offered | Not more than 50.00% of the Net Issue |
| NII (HNI) Shares Offered | Not less than 15.00% of the Net Issue |
| Retail Shares Offered | Not less than 35.00% of the Net Issue |
| Market Maker Shares Offered | 2,04,000 (5.07%) |

## Subscription Details
| Category | Day 1 | Day 2 | Day 3 |
|---|---|---|---|
| QIB | 0.50x | 2.10x | 45.20x |
| NII | 1.10x | 5.40x | 120.75x |
| bNII (bids above ₹10L) | 0.90x | 4.00x | 98.10x |
| Individual Investors | 2.00x | 8.30x | 60.40x |
| Total | 1.30x | 5.60x | 70.15x |

## Promoter Holding
Pre Issue Promoter Holding: 95.50%
Post Issue Promoter Holding: 70.25%

## Financial Performance (Amount in ₹ Crore)
| Period Ended | 31 Mar 2026 | 31 Mar 2025 | 31 Mar 2024 |
|---|---|---|---|
| Assets | 120.40 | 98.75 | 80.10 |
| Total Income | 210.55 | 180.20 | 150.30 |
| Revenue | 208.10 | 178.00 | 149.00 |
| Profit After Tax | 14.80 | 10.25 | 7.90 |
| EBITDA | 25.30 | 19.10 | 14.20 |
| Net Worth | 55.60 | 40.80 | 30.55 |
| Total Borrowing | 30.10 | 28.40 | 25.00 |
| Debt/Equity | 0.54 | 0.70 | 0.82 |

## Key Performance Indicators
| KPI | Values |
|---|---|
| ROE | 26.62% |
| ROCE | 24.10% |
| RoNW | 26.62% |
| PAT Margin | 7.11% |
| EBITDA Margin | 12.16% |
| Price to Book Value | 2.53 |
| Current Ratio | 1.45 |
| Interest Coverage Ratio | 6.20 |
| Net Asset Value per Share | ₹50.55 |

| Valuation | Pre IPO | Post IPO |
|---|---|---|
| EPS (₹) | 13.45 | 9.96 |
| P/E (x) | 9.52 | 12.85 |

EPS (Post Bonus, Diluted): 9.96
P/E at Upper Price Band: 12.85

## Objects of the Issue
| S.No | Objects of the Issue | Amount (₹ Cr) |
|---|---|---|
| 1 | Funding capital expenditure for a new plant | 20.00 |
| 2 | Working capital requirements | 12.00 |
| 3 | General corporate purposes | 7.94 |

## Business Strengths
1. Integrated manufacturing facility with in-house
   testing laboratory.
2. Long-standing relationships with key customers.
3. Experienced promoters and management team.

## Risk Factors
- Dependence on a limited number of customers.
- Volatility in raw material prices.

## Peer Comparison
| Company | Revenue | PAT | EPS | P/E | RONW | Debt/Equity |
|---|---|---|---|---|---|---|
| Sample Greentech Industries Limited | 208.10 | 14.80 | 13.45 | 9.52 | 26.62% | 0.54 |
| Alpha Green Ltd | 410.00 | 22.10 | 8.20 | 31.40 | 14.20% | 0.35 |

## Promoters
1. Mr. Example Promoter One
2. Mrs. Example Promoter Two

## Registrar Details
Name: Bigshare Services Pvt Ltd
Phone: +91-22-00000000
Email: ipo@example.com
Website: https://www.example.com

## Lead Manager
- Example Capital Advisors Pvt Ltd

Market Maker: Example Broking Ltd

## Source Links
DRHP: https://www.nseindia.com/example/drhp.pdf
RHP: https://www.nseindia.com/example/rhp.pdf
NSE IPO Page: https://www.nseindia.com/market-data/example
`;

test("detailed IPO document without markers: aliases, tables, sections, tentative dates", () => {
  const r = parseIPOQuickPaste(DETAILED);
  const v = r.values;
  assert.match(r.info.join("\n"), /No \[IPOWEB IPO\] markers found/);
  assert.equal(v.name, "Sample Greentech Industries Limited", "taken from the document title");
  assert.deepEqual([v.openDate, v.closeDate], ["2026-11-24", "2026-11-26"], "IPO Date range split");
  assert.deepEqual([v.faceValue, v.priceBand, v.lotSize], ["₹10 per share", "₹121 to ₹128 per share", "1,000 Shares"], "lines without a colon");
  assert.equal(v.freshIssue, "31,20,000 shares (aggregating up to ₹39.94 Cr)", "Fresh Issue Amount alias, value kept exactly");
  assert.equal(v.issueSize, "40,20,000 shares (aggregating up to ₹51.46 Cr)");
  assert.deepEqual([v.issueType, v.listingAt, v.marketCapPostIPO], ["Bookbuilding IPO", "NSE SME", "₹189.92 Cr"]);
  assert.deepEqual([v.allotmentDate, v.refundDate, v.dematCreditDate], ["2026-11-27", "2026-11-28", "2026-11-28"], "tentative timeline dates parsed");
  assert.match(r.info.join("\n"), /allotmentDate .* tentative/);
  assert.deepEqual(r.duplicates.find((d) => d.field === "listingDate")?.options.map((o) => [o.value, o.line > 0]), [["2026-12-01", true], ["2026-12-02", true]], "conflicting listing dates must be resolved by the admin");
  assert.equal(v.listingDate, undefined);
  assert.deepEqual([v.retailMinLot, v.retailMinShares, v.retailMinAmount, v.retailMaxAmount, v.sHniShares, v.bHniAmount], ["2", "2,000", "₹2,56,000", "₹2,56,000", "3,000", "₹10,24,000"], "SME individual investor rows");
  assert.equal(v.minimumInvestment, "₹2,56,000", "upper band = minimum investment");
  assert.deepEqual([v.qibReservation, v.niiReservation, v.retailReservation], ["Not more than 50.00% of the Net Issue", "Not less than 15.00% of the Net Issue", "Not less than 35.00% of the Net Issue"]);
  assert.deepEqual([v.qibSubscription, v.niiSubscription, v.retailSubscription, v.subscription], ["45.20x", "120.75x", "60.40x", "70.15x"], "latest day column");
  assert.deepEqual([v.prePromoterHolding, v.postPromoterHolding], ["95.50%", "70.25%"]);
  assert.deepEqual([v.revenueFY2026, v.revenueFY2025, v.revenueFY2024], ["208.10 (Amount in ₹ Crore)", "178.00 (Amount in ₹ Crore)", "149.00 (Amount in ₹ Crore)"], "each year in its own field");
  assert.deepEqual([v.profitFY2026, v.profitFY2024, v.totalAssetsFY2025], ["14.80 (Amount in ₹ Crore)", "7.90 (Amount in ₹ Crore)", "98.75 (Amount in ₹ Crore)"]);
  assert.equal(v.debtToEquity, "0.54", "latest FY debt/equity");
  assert.deepEqual([v.roe, v.roce, v.ronw, v.patMargin, v.ebitdaMargin, v.pbRatio, v.bookValue], ["26.62%", "24.10%", "26.62%", "7.11%", "12.16%", "2.53", "₹50.55"]);
  assert.equal(v.dilutedEPS, "9.96", "EPS (Post Bonus, Diluted)");
  assert.deepEqual(r.duplicates.find((d) => d.field === "eps")?.options.map((o) => [o.value, o.note]), [["13.45 (₹)", "Pre IPO"], ["9.96 (₹)", "Post IPO"]], "pre/post EPS offered as a choice (unit from the label kept)");
  assert.deepEqual(r.duplicates.find((d) => d.field === "peRatio")?.options.map((o) => o.value), ["9.52", "12.85"]);
  assert.equal(v.objectsOfIssue, "S.No | Objects of the Issue | Amount (₹ Cr)\n1 | Funding capital expenditure for a new plant | 20.00\n2 | Working capital requirements | 12.00\n3 | General corporate purposes | 7.94", "objects table kept as complete text");
  assert.equal(v.strengths, "Integrated manufacturing facility with in-house testing laboratory.\nLong-standing relationships with key customers.\nExperienced promoters and management team.", "numbered list, wrapped item joined");
  assert.equal(v.risks, "Dependence on a limited number of customers.\nVolatility in raw material prices.");
  assert.deepEqual([v.peerRevenue, v.peerPAT, v.peerEPS, v.peerPE, v.peerDebtEquity], ["208.10", "14.80", "13.45", "9.52", "0.54"]);
  assert.deepEqual([v.peer1Name, v.peer1Revenue, v.peer1PE, v.peer1RONW], ["Alpha Green Ltd", "410.00", "31.40", "14.20%"]);
  assert.equal(v.registrar, "Bigshare Services Pvt Ltd", "Registrar Details section");
  assert.equal(v.leadManagers, "Example Capital Advisors Pvt Ltd", "Lead Manager heading with a bullet");
  assert.equal(v.marketMaker, "Example Broking Ltd");
  assert.deepEqual([v.drhpLink, v.rhpLink], ["https://www.nseindia.com/example/drhp.pdf", "https://www.nseindia.com/example/rhp.pdf"], "Source Links section");
  assert.deepEqual(r.errors, []);

  // Unsupported data is reported with line, label and value — never silently dropped.
  const has = (label: RegExp, reason?: RegExp) => r.unsupported.some((u) => label.test(u.label) && (!reason || reason.test(u.reason)));
  for (const label of [/^Net Issue$/, /^Designated Exchange$/, /Current Ratio/, /Interest Coverage/, /^EBITDA$/, /Net Worth/, /Total Borrowing/, /Minimum Investment at Lower Band/, /Market Maker/, /bNII/, /Cut-off time/, /^Promoters$/, /^Phone$/, /^Email$/, /^Website$/, /NSE IPO Page/])
    assert.ok(has(label), `unsupported reported: ${label}`);
  assert.ok(has(/^GMP$/, /GMP data is not imported/), "GMP excluded");
  assert.ok(has(/Total Income/, /Revenue value exists/), "Total Income not mixed into revenue when Revenue exists");
  assert.ok(has(/Debt\/Equity FY2025/, /FY2026 was used/) && has(/Debt\/Equity FY2024/), "older debt/equity years reported");
  assert.ok(r.unsupported.find((u) => u.label === "Promoters")!.value.includes("Mrs. Example Promoter Two"), "section text kept in the report");
  assert.ok(r.unsupported.every((u) => u.line > 0));
  assert.ok(r.found.length >= 55, `found ${r.found.length}`);
});

test("table header rows such as 'Event | Date' are titles, not data", () => {
  const r = parseIPOQuickPaste("IPO Name: T Ltd\n| Event | Date |\n|---|---|\n| Basis of Allotment | 27 Nov 2026 |");
  assert.equal(r.values.allotmentDate, "2026-11-27");
  assert.ok(!r.unsupported.some((u) => u.label === "Event"));
});

// Regressions from the Shree Siddhivinayak Greentech extraction report.
test("subscription text such as 'Not Yet Open' is a validation error with a leave-blank suggestion", () => {
  const r = parseIPOQuickPaste(`IPO Name: S Ltd
## Subscription Details
QIB: Not Yet Open
| Category | Subscription (x) |
|---|---|
| Retail / Individual | Not Yet Open |
| NII | 3.10x |
| Total | 120 times |`);
  const err = r.errors.filter((e) => e.field === "qibSubscription" || e.field === "retailSubscription");
  assert.equal(err.length, 2);
  assert.ok(err.every((e) => /not a subscription figure/.test(e.message) && /leave this field blank/.test(e.message) && e.line! > 0));
  assert.equal(r.values.qibSubscription, undefined);
  assert.equal(r.values.retailSubscription, undefined);
  assert.equal(r.values.niiSubscription, "3.10x");
  assert.equal(r.values.subscription, "120 times");
  assert.equal(parseIPOQuickPaste("IPO Name: S\nSubscription:\nRetail / Individual: 4.5x").values.retailSubscription, "4.5x", "Retail / Individual → Retail Subscription");
});

test("financial figures reject N/A and explanations: left blank (reported), never accepted as numbers", () => {
  const r = parseIPOQuickPaste(`IPO Name: S Ltd
ROE: N/A
ROCE: N/A as the company was loss-making in FY24
RONW: Not applicable
PAT Margin: Negative
EPS: ₹7.12 per share
P/E Ratio: 12.85x
Revenue FY2025: 178.00 (₹ Cr)
Debt to Equity: 0.54 approx`);
  for (const f of ["roe", "roce", "ronw", "patMargin"] as const) assert.equal(r.values[f], undefined, `${f} blank`);
  assert.ok(r.missing.includes("roe") && r.missing.includes("roce"), "shown as missing");
  assert.match(r.info.join("\n"), /roce \(line 3\): .*not a number; the field was left blank/, "explanatory text reported, digits inside it ignored");
  assert.ok(!r.errors.some((e) => e.field === "roe" || e.field === "roce"));
  assert.deepEqual([r.values.eps, r.values.peRatio, r.values.revenueFY2025], ["₹7.12 per share", "12.85x", "178.00 (₹ Cr)"], "real figures still accepted");
  assert.ok(r.errors.some((e) => e.field === "debtToEquity"), "number followed by words is not a plain figure");
});

test("Retail / Individual Investors → Retail Reservation; Market Maker reservation is never the market maker name", () => {
  const r = parseIPOQuickPaste(`IPO Name: S Ltd
## IPO Reservation
| Investor Category | Shares Offered |
|---|---|
| Retail / Individual Investors | Not less than 35.00% of the Net Issue |
| Market Maker | 2,04,000 shares (5.07%) |
Market Maker: 2,04,000 shares (5.07%)

Market Maker Reservation: 2,04,000 shares
Market Maker: Example Broking Ltd`);
  assert.equal(r.values.retailReservation, "Not less than 35.00% of the Net Issue");
  assert.equal(r.values.marketMaker, "Example Broking Ltd", "only the real name maps to Market Maker");
  const mm = r.unsupported.filter((u) => /market maker/i.test(u.label));
  assert.equal(mm.length, 3, "table row, in-section label and 'Market Maker Reservation' are reported");
  assert.ok(mm.every((u) => /Market maker reservation/.test(u.reason)));
  const outside = parseIPOQuickPaste("IPO Name: S\nMarket Maker: 2,04,000 shares (5.07%)");
  assert.equal(outside.values.marketMaker, undefined);
  assert.match(outside.errors.map((e) => e.message).join(), /looks like market maker reservation data/);
});

test("standalone Note paragraphs are informational notes, not unsupported labels", () => {
  const r = parseIPOQuickPaste(`IPO Name: S Ltd
Price Band: ₹121 to ₹128

Note: Figures are as per the RHP.
The company may revise the timeline.

Note - Market data is indicative.
*Amounts in ₹ Crore
Registrar: Bigshare Services Pvt Ltd
Objects of the Issue:
1. Capital expenditure
Note: Amounts are estimates.`);
  assert.deepEqual(r.notes.map((n) => [n.line, n.text]), [
    [4, "Note: Figures are as per the RHP.\nThe company may revise the timeline."],
    [7, "Note - Market data is indicative."],
    [8, "*Amounts in ₹ Crore"],
  ]);
  assert.ok(!r.unsupported.some((u) => /note|amounts|company may/i.test(`${u.label} ${u.value}`)), "notes are not unsupported fields");
  assert.equal(r.values.registrar, "Bigshare Services Pvt Ltd", "label after a note is still parsed");
  assert.equal(r.values.objectsOfIssue, "1. Capital expenditure\nNote: Amounts are estimates.", "a note inside a section stays with that section's text");
});

// Jio Platforms test regressions. The input follows the IPO admin form's own section names and labels.
// Reconstructed from the extraction report (2 validation errors, 17 unsupported, 55 missing);
// figures are placeholders. TODO: replace with the exact Jio Platforms input once supplied.
const JIO_STYLE = `Basic IPO Information
IPO Name: Jio Platforms Limited
IPO Type: MAINBOARD
Status: UPCOMING
Price Band: ₹100 to ₹105
Lot Size: 142 Shares
Exchange: NSE, BSE
DRHP & RHP Documents
DRHP Link: https://www.sebi.gov.in/filings/example-drhp.pdf
RHP Link:
IPO Signal / Risk Data
Debt Risk: LOW
Valuation: FAIR
Business Risk: MEDIUM
GMP HISTORY TRACKER
GMP Date: 2026-11-20
GMP Value: 25
IPO Market Lot
Retail Min Lot: 1
Retail Min Shares: 142
Retail Min Amount: ₹14,910
Retail Max Lot: 13
Retail Max Shares: 1,846
Retail Max Amount: ₹1,93,830
sHNI Lot: 14
S-HNI Lot: 14
bHNI Lot: 68
B-HNI Lot: 68
Financial Performance
Revenue FY2026: 1,20,000
PAT FY2026: 25,000
Total Assets FY2026: 3,50,000
Promoter Holding & Anchor Investors
Pre IPO Promoter Holding: 100%
Post IPO Promoter Holding:
IPO Fundamentals
Market Cap (Post IPO): 435000
ROE: 18.2%
Debt / Equity: 0.40
Peer Comparison
PEER 1
Peer Name: Alpha Telecom Ltd
Revenue: 1,50,000
PAT: 9,000
EPS: 12.5
P/E: 40.1
ROE: 11.0%
RONW: 10.5%
Debt / Equity: 1.20
PEER 2
Peer Name: Beta Digital Ltd
Revenue:
PAT: 4,200
EPS:
P/E: 55.0
ROE:
RONW:
Debt / Equity:
PEER 3
Peer Name:
Revenue:
PAT:`;

test("Jio Platforms style input: form sections are headings, lot aliases, peers per section, GMP excluded", () => {
  const r = parseIPOQuickPaste(JIO_STYLE);
  const v = r.values;
  assert.deepEqual(r.errors, [], "0 validation errors with corrected values");
  assert.deepEqual(r.duplicates.map((d) => d.field), [], "same value under two aliases is not a duplicate");
  assert.equal(v.name, "Jio Platforms Limited", "section heading never becomes the IPO name");
  assert.deepEqual([v.retailMinLot, v.retailMinShares, v.retailMinAmount, v.retailMaxLot, v.retailMaxShares, v.retailMaxAmount, v.sHniLot, v.bHniLot],
    ["1", "142", "₹14,910", "13", "1,846", "₹1,93,830", "14", "68"]);
  assert.equal(v.marketCapPostIPO, "435000", "plain number accepted");
  assert.equal(v.valuation, "FAIR");
  assert.deepEqual([v.peer1Name, v.peer1Revenue, v.peer1PAT, v.peer1EPS, v.peer1PE, v.peer1ROE, v.peer1RONW, v.peer1DebtEquity],
    ["Alpha Telecom Ltd", "1,50,000", "9,000", "12.5", "40.1", "11.0%", "10.5%", "1.20"]);
  assert.deepEqual([v.peer2Name, v.peer2PAT, v.peer2PE], ["Beta Digital Ltd", "4,200", "55.0"]);
  for (const f of ["peer2Revenue", "peer2EPS", "peer3Name", "peer3Revenue", "rhpLink", "postPromoterHolding"] as const) assert.equal(v[f], undefined, `${f} empty stays blank`);
  assert.ok(!("peerRevenue" in v) && !("peerPAT" in v), "PEER n values never go to the common IPO peer fields");
  assert.equal(v.roe, "18.2%", "IPO ROE separate from peer ROE");
  assert.deepEqual(r.unsupported.map((u) => u.label), ["GMP Date", "GMP Value"], "only GMP is reported; no section heading or empty peer value");
  assert.ok(r.unsupported.every((u) => /GMP data is not imported/.test(u.reason)));
  for (const gmp of QUICK_PASTE_EXCLUDED_FIELDS) assert.ok(!(gmp in v));
  assert.ok(r.missing.includes("peer3Name") && r.missing.includes("rhpLink") && !r.missing.includes("peer1Name"), "missing = genuinely absent only");
});

test("valuation accepts only ATTRACTIVE / FAIR / EXPENSIVE", () => {
  const bad = parseIPOQuickPaste("IPO Name: J Ltd\nValuation: MODERATE");
  assert.equal(bad.values.valuation, undefined);
  assert.match(bad.errors.find((e) => e.field === "valuation")!.message, /"MODERATE" is not one of ATTRACTIVE, FAIR, EXPENSIVE/);
  assert.equal(parseIPOQuickPaste("IPO Name: J Ltd\nValuation: Fair").values.valuation, "FAIR");
});

test("Market Cap (Post IPO): plain and ₹ Crore figures accepted; guidance says ₹ Crore", async () => {
  const { QUICK_PASTE_FIELD_HINTS } = await import("@/lib/ipoQuickPaste");
  for (const value of ["435000", "4,35,000", "₹4,35,000 Cr", "₹4.35 lakh crore", "189.92"]) {
    assert.ok(parseIPOQuickPaste(`IPO Name: J\nMarket Cap (Post IPO): ${value}`).values.marketCapPostIPO, value);
  }
  assert.match(QUICK_PASTE_FIELD_HINTS.marketCapPostIPO!, /₹ Crore/);
});

test("every IPO admin form label (incl. PEER 1/2/3 blocks) maps to its own field", async () => {
  const { quickPasteFieldInfo } = await import("@/lib/ipoQuickPaste");
  const fs = await import("node:fs");
  const src = fs.readFileSync("app/admin/page.tsx", "utf8");
  const formJSX = src.slice(src.indexOf("<form\n"), src.indexOf("</form>"));
  const sample = (field: (typeof QUICK_PASTE_FIELDS)[number]) => {
    const { kind, options } = quickPasteFieldInfo(field);
    return kind === "date" ? "2026-11-24" : kind === "url" ? (field === "growwIPOUrl" ? "https://groww.in/ipo/j-ltd" : "https://example.com/x") : kind === "enum" ? options![0] : kind === "isin" ? "INE002A01018" : kind === "text" || kind === "block" || kind === "list" ? "Sample text" : "12";
  };
  const pairs = [...formJSX.matchAll(/admin(?:Field|Textarea|Select)\("(\w+)",\s*"([^"]+)"/g)].map((m) => [m[1], m[2]] as const)
    .filter(([f]) => QUICK_PASTE_FIELDS.includes(f as never));
  assert.ok(pairs.length > 80);
  for (const [field, label] of pairs) {
    const r = parseIPOQuickPaste(`${field === "name" ? "" : "IPO Name: J Ltd\n"}${label}: ${sample(field as never)}`);
    assert.ok(r.values[field as keyof typeof r.values] !== undefined, `"${label}" → ${field}`);
  }
  const loop = [...formJSX.matchAll(/admin(?:Field|Textarea|Select)\(`\$\{prefix\}(\w+)`[^,]*,\s*"([^"]+)"/g)].map((m) => [m[1], m[2]] as const);
  assert.equal(loop.length, 8);
  for (const i of [1, 2, 3]) for (const [metric, label] of loop) {
    const field = `peer${i}${metric}` as (typeof QUICK_PASTE_FIELDS)[number];
    const r = parseIPOQuickPaste(`IPO Name: J Ltd\nPEER ${i}\n${label}: ${sample(field)}`);
    assert.ok(r.values[field] !== undefined, `PEER ${i} "${label}" → ${field}`);
  }
});

test("form section headings alone are never fields or values, even right after an empty label", () => {
  const headings = ["Basic IPO Information", "Subscription", "DRHP & RHP Documents", "IPO Signal / Risk Data", "GMP HISTORY TRACKER", "IPO Details", "Financial Performance", "IPO Market Lot", "IPO Reservation", "Promoter Holding & Anchor Investors", "IPO Fundamentals", "Peer Comparison", "PEER 1", "PEER 2", "PEER 3"];
  const r = parseIPOQuickPaste(["IPO Name: J Ltd", "Registrar:", ...headings.flatMap((h) => [h, "Lead Manager:"])].join("\n"));
  assert.deepEqual(r.values, { name: "J Ltd" });
  assert.deepEqual(r.unsupported, []);
  assert.deepEqual(r.errors, []);
});
