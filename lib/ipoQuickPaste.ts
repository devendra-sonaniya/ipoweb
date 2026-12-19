/**
 * Deterministic IPO Quick Paste parser for the IPO Admin form (no AI, no network).
 *
 * Accepts the "[IPOWEB IPO] ... [/IPOWEB IPO]" format and detailed IPO documents without markers.
 * Recognises "Label: value", "Label<TAB/spaces>value", key/value tables, headings (markdown,
 * ALL CAPS or Title Case section names), section tables (lot size, reservation, subscription,
 * financials, peers) and bullet/numbered lists. Every extracted value maps to an EXISTING IPO
 * form field; anything without a field is reported as unsupported (never silently dropped).
 * Conflicting duplicates are returned for the admin to resolve; nothing is auto-picked.
 * GMP and GMP-derived listing predictions are intentionally not extracted.
 */

import { parseISINInput } from "./isin";

export const QUICK_PASTE_FIELDS = [
  "name", "type", "status", "sentiment", "priceBand", "faceValue", "lotSize", "minimumInvestment",
  "issueSize", "freshIssue", "offerForSale", "issueType", "listingExchange", "listingAt", "listingPrice",
  "openDate", "closeDate", "allotmentDate", "refundDate", "dematCreditDate", "listingDate", "lastUpdated",
  "subscription", "qibSubscription", "niiSubscription", "retailSubscription", "employeeSubscription", "shareholderSubscription", "subscriptionSource",
  "qibReservation", "niiReservation", "retailReservation", "employeeReservation", "shareholderReservation",
  "retailMinLot", "retailMinShares", "retailMinAmount", "retailMaxLot", "retailMaxShares", "retailMaxAmount",
  "sHniLot", "sHniShares", "sHniAmount", "bHniLot", "bHniShares", "bHniAmount",
  "employeeDiscount", "retailDiscount", "prePromoterHolding", "postPromoterHolding", "anchorAllocation", "anchorDetails",
  "revenueFY2024", "revenueFY2025", "revenueFY2026", "profitFY2024", "profitFY2025", "profitFY2026",
  "totalAssetsFY2024", "totalAssetsFY2025", "totalAssetsFY2026", "financials",
  "marketCapPostIPO", "bookValue", "eps", "dilutedEPS", "peRatio", "industryPE", "pbRatio", "roe", "roce", "ronw",
  "patMargin", "ebitdaMargin", "debtToEquity", "ipoValuation", "revenueGrowth", "patGrowth",
  "debtRisk", "valuation", "businessRisk", "strengths", "risks",
  "companyAddress", "companyOverview", "businessModel", "objectsOfIssue",
  "peerRevenue", "peerPAT", "peerEPS", "peerPE", "peerMarketCap", "peerROE", "peerDebtEquity", "peerTotalAssets",
  ...([1, 2, 3] as const).flatMap((i) => (["Name", "Revenue", "PAT", "EPS", "PE", "MarketCap", "ROE", "RONW", "DebtEquity", "TotalAssets"] as const).map((m) => `peer${i}${m}` as const)),
  "registrar", "allotmentLink", "leadManagers", "marketMaker", "drhpLink", "rhpLink", "growwIPOUrl", "officialSource", "isin",
] as const;
export type QuickPasteField = (typeof QUICK_PASTE_FIELDS)[number];

/** Excluded on purpose (GMP / GMP-derived predictions). */
export const QUICK_PASTE_EXCLUDED_FIELDS = ["gmp", "listingGain", "gmpHistory", "gmpTrend", "gmpSource"] as const;

type Kind = "text" | "number" | "integer" | "date" | "url" | "enum" | "block" | "list" | "isin";
type Context = "subscription" | "reservation" | "financial" | "peer" | "peer1" | "peer2" | "peer3" | "lots" | "registrar" | "links" | "gmp" | "unsupported" | null;
type Spec = { kind: Kind; labels: string[]; options?: readonly string[] };

export const IPO_TYPE_OPTIONS = ["MAINBOARD", "SME", "NSE SME", "BSE SME"] as const;
const ENUMS = {
  status: ["OPEN", "UPCOMING", "CLOSED", "LISTED"],
  sentiment: ["POSITIVE", "NEUTRAL", "NEGATIVE", "BULLISH", "BEARISH"],
  risk: ["LOW", "MEDIUM", "HIGH"],
  valuation: ["ATTRACTIVE", "FAIR", "EXPENSIVE"],
  exchange: ["NSE", "BSE"],
  official: ["DRHP", "RHP", "NSE", "BSE", "SEBI"],
} as const;

const s = (kind: Kind, labels: string[], options?: readonly string[]): Spec => ({ kind, labels, options });
const YEARS = [2024, 2025, 2026] as const;
type Year = (typeof YEARS)[number];
const PEER_METRICS = ["Revenue", "PAT", "EPS", "PE", "MarketCap", "ROE", "RONW", "DebtEquity", "TotalAssets"] as const;
/** Extra spellings for "Peer N <metric>" labels (slash and non-slash), in addition to "peer N pe" / "peer N debt equity". */
const PEER_METRIC_ALIASES: Partial<Record<(typeof PEER_METRICS)[number], string[]>> = {
  PE: ["p/e", "p/e ratio", "pe ratio"],
  DebtEquity: ["debt/equity", "debt to equity", "d/e", "debt equity ratio", "debt/equity ratio"],
};

const SPECS = {
  name: s("text", ["ipo name", "company name", "issuer name", "name of the company", "name"]),
  type: s("enum", ["ipo type", "type", "issue category", "ipo category"], IPO_TYPE_OPTIONS),
  status: s("enum", ["ipo status", "status", "issue status"], ENUMS.status),
  sentiment: s("enum", ["market sentiment", "sentiment"], ENUMS.sentiment),
  priceBand: s("number", ["price band", "issue price band", "issue price", "ipo price band", "ipo price"]),
  faceValue: s("number", ["face value", "face value per share"]),
  lotSize: s("integer", ["lot size", "market lot", "minimum lot", "bid lot", "lot size shares"]),
  minimumInvestment: s("number", ["minimum investment", "min investment", "minimum application amount", "minimum investment at upper band", "minimum investment at upper price band", "minimum amount"]),
  issueSize: s("number", ["issue size", "total issue size", "ipo size", "total issue"]),
  freshIssue: s("number", ["fresh issue", "fresh issue size", "fresh issue amount"]),
  offerForSale: s("number", ["offer for sale", "ofs", "ofs size", "offer for sale amount"]),
  issueType: s("text", ["issue type", "issue method"]),
  listingExchange: s("text", ["listing exchange", "exchange", "exchanges", "stock exchange", "listing on"]),
  listingAt: s("text", ["listing at"]),
  listingPrice: s("number", ["listing price"]),
  openDate: s("date", ["open date", "ipo open date", "issue open date", "issue opens", "opening date", "ipo opens on", "bid opening date"]),
  closeDate: s("date", ["close date", "ipo close date", "issue close date", "issue closes", "closing date", "ipo closes on", "bid closing date"]),
  allotmentDate: s("date", ["allotment date", "basis of allotment", "basis of allotment date", "allotment"]),
  refundDate: s("date", ["refund date", "initiation of refunds", "refunds", "refund initiation"]),
  dematCreditDate: s("date", ["demat credit date", "demat credit", "credit of shares to demat", "credit of shares to demat account", "share credit"]),
  listingDate: s("date", ["listing date", "ipo listing date", "date of listing"]),
  lastUpdated: s("date", ["last updated", "updated on"]),
  subscription: s("number", ["total subscription", "overall subscription", "subscription"]),
  qibSubscription: s("number", ["qib subscription"]),
  niiSubscription: s("number", ["nii subscription", "hni subscription", "nii/hni subscription"]),
  retailSubscription: s("number", ["retail subscription", "rii subscription"]),
  employeeSubscription: s("number", ["employee subscription"]),
  shareholderSubscription: s("number", ["shareholder subscription"]),
  subscriptionSource: s("enum", ["subscription source", "subscription exchange"], ENUMS.exchange),
  qibReservation: s("number", ["qib reservation", "qib quota", "qib shares offered"]),
  niiReservation: s("number", ["nii reservation", "hni reservation", "nii quota", "nii shares offered"]),
  retailReservation: s("number", ["retail reservation", "retail quota", "retail shares offered"]),
  employeeReservation: s("number", ["employee reservation", "employee shares offered"]),
  shareholderReservation: s("number", ["shareholder reservation", "shareholder shares offered"]),
  retailMinLot: s("integer", ["retail min lot", "retail min lots", "retail minimum lot", "retail minimum lots"]),
  retailMinShares: s("integer", ["retail min shares", "retail minimum shares", "minimum shares", "minimum bid", "minimum order quantity"]),
  retailMinAmount: s("number", ["retail min amount", "retail minimum amount"]),
  retailMaxLot: s("integer", ["retail max lot", "retail max lots", "retail maximum lot", "retail maximum lots"]),
  retailMaxShares: s("integer", ["retail max shares", "retail maximum shares"]),
  retailMaxAmount: s("number", ["retail max amount", "retail maximum amount"]),
  sHniLot: s("integer", ["s-hni lot", "s-hni lots", "shni lot", "shni lots", "s hni lot", "s hni lots", "small hni lot", "small hni lots"]),
  sHniShares: s("integer", ["s-hni shares", "shni shares", "s hni shares", "small hni shares"]),
  sHniAmount: s("number", ["s-hni amount", "shni amount", "s hni amount", "small hni amount"]),
  bHniLot: s("integer", ["b-hni lot", "b-hni lots", "bhni lot", "bhni lots", "b hni lot", "b hni lots", "big hni lot", "big hni lots"]),
  bHniShares: s("integer", ["b-hni shares", "bhni shares", "b hni shares", "big hni shares"]),
  bHniAmount: s("number", ["b-hni amount", "bhni amount", "b hni amount", "big hni amount"]),
  employeeDiscount: s("number", ["employee discount"]),
  retailDiscount: s("number", ["retail discount"]),
  prePromoterHolding: s("number", ["pre ipo promoter holding", "pre issue promoter holding", "promoter holding pre issue", "promoter holding pre ipo", "promoter holding pre"]),
  postPromoterHolding: s("number", ["post ipo promoter holding", "post issue promoter holding", "promoter holding post issue", "promoter holding post ipo", "promoter holding post"]),
  anchorAllocation: s("text", ["anchor allocation", "anchor portion", "anchor investor portion"]),
  anchorDetails: s("block", ["anchor details", "anchor investors", "anchor investor details"]),
  revenueFY2024: s("number", []), revenueFY2025: s("number", []), revenueFY2026: s("number", []),
  profitFY2024: s("number", []), profitFY2025: s("number", []), profitFY2026: s("number", []),
  totalAssetsFY2024: s("number", []), totalAssetsFY2025: s("number", []), totalAssetsFY2026: s("number", []),
  financials: s("block", ["financials", "financial summary", "financial notes", "financial highlights"]),
  marketCapPostIPO: s("number", ["market cap post ipo", "post issue market cap", "post issue market capitalization", "post issue market capitalisation", "market capitalisation", "market capitalization", "market cap", "market cap post issue"]),
  bookValue: s("number", ["book value", "book value per share", "nav per share", "net asset value per share", "nav"]),
  eps: s("number", ["eps", "earnings per share", "basic eps", "eps post ipo", "eps pre ipo"]),
  dilutedEPS: s("number", ["diluted eps", "eps diluted"]),
  peRatio: s("number", ["p/e ratio", "pe ratio", "p/e", "price to earnings", "p/e at upper price band", "p/e at upper band", "p/e post ipo", "p/e pre ipo"]),
  industryPE: s("number", ["industry p/e", "industry pe", "industry p/e ratio"]),
  pbRatio: s("number", ["p/b ratio", "pb ratio", "p/b", "price to book", "price to book value"]),
  roe: s("number", ["roe", "return on equity"]),
  roce: s("number", ["roce", "return on capital employed"]),
  ronw: s("number", ["ronw", "return on net worth"]),
  patMargin: s("number", ["pat margin", "net profit margin"]),
  ebitdaMargin: s("number", ["ebitda margin"]),
  debtToEquity: s("number", ["debt to equity", "debt/equity", "d/e ratio", "debt equity ratio", "debt/equity ratio"]),
  ipoValuation: s("text", ["ipo valuation"]),
  revenueGrowth: s("number", ["revenue growth"]),
  patGrowth: s("number", ["pat growth", "profit growth"]),
  debtRisk: s("enum", ["debt risk", "debt level"], ENUMS.risk),
  valuation: s("enum", ["valuation", "valuation view", "valuation rating"], ENUMS.valuation),
  businessRisk: s("enum", ["business risk", "business risk level"], ENUMS.risk),
  strengths: s("list", ["strengths", "key strengths", "competitive strengths", "business strengths", "company strengths", "our strengths"]),
  risks: s("list", ["risks", "weaknesses", "risks and weaknesses", "key risks", "risk factors", "key risk factors", "internal risk factors"]),
  companyAddress: s("block", ["company address", "registered office", "registered office address", "address", "company contact"]),
  companyOverview: s("block", ["company overview", "overview", "about the company", "about company", "company profile"]),
  businessModel: s("block", ["business model", "business", "business overview", "business description"]),
  objectsOfIssue: s("block", ["objects of the issue", "objects of issue", "issue objects", "objects", "use of proceeds", "objects of the offer", "issue objectives"]),
  peerRevenue: s("number", ["ipo revenue"]), peerPAT: s("number", ["ipo pat"]), peerEPS: s("number", ["ipo eps"]), peerPE: s("number", ["ipo p/e", "ipo pe"]),
  peerMarketCap: s("number", ["ipo market cap"]), peerROE: s("number", ["ipo roe"]), peerDebtEquity: s("number", ["ipo debt equity", "ipo debt/equity"]), peerTotalAssets: s("number", ["ipo total assets"]),
  ...(Object.fromEntries(([1, 2, 3] as const).flatMap((i) => [
    [`peer${i}Name`, s("text", [`peer ${i} name`, `peer ${i}`])],
    ...PEER_METRICS.map((m) => [`peer${i}${m}`, s("number", [`peer ${i} ${m.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()}`, ...(PEER_METRIC_ALIASES[m] ?? []).map((a) => `peer ${i} ${a}`)])]),
  ])) as Record<`peer${1 | 2 | 3}${"Name" | (typeof PEER_METRICS)[number]}`, Spec>),
  registrar: s("text", ["registrar", "registrar to the issue", "ipo registrar", "registrar name"]),
  allotmentLink: s("url", ["allotment link", "allotment status link", "registrar link", "allotment status"]),
  leadManagers: s("text", ["lead managers", "lead manager", "book running lead managers", "book running lead manager", "brlm", "brlms", "merchant banker", "lead manager to the issue"]),
  marketMaker: s("text", ["market maker"]),
  drhpLink: s("url", ["drhp link", "drhp"]),
  rhpLink: s("url", ["rhp link", "rhp"]),
  growwIPOUrl: s("url", ["groww ipo link", "groww ipo url", "groww link"]),
  officialSource: s("enum", ["official source", "source document", "official documents", "official document"], ENUMS.official),
  isin: s("isin", ["isin", "isin code", "isin no", "isin number", "equity isin", "isin of equity shares"]),
} satisfies Record<QuickPasteField, Spec>;

// FY financial labels: "Revenue FY2025", "PAT FY25", "Total Assets FY 2026".
const FY_METRICS = {
  revenue: ["revenue", "revenue from operations", "total revenue", "sales", "net sales"],
  profit: ["pat", "profit after tax", "net profit", "profit", "profit for the year", "pat profit after tax"],
  totalAssets: ["total assets", "assets"],
} as const;
const TOTAL_INCOME = ["total income", "income"]; // used for revenue only when no Revenue row/label exists
for (const year of YEARS) for (const [metric, words] of Object.entries(FY_METRICS)) {
  SPECS[`${metric}FY${year}` as QuickPasteField].labels.push(...words.map((w) => `${w} fy${year}`));
}

const GMP_LABELS = new Set(["gmp", "current gmp", "gmp date", "gmp value", "gmp history tracker", "latest gmp", "grey market premium", "gmp history", "gmp trend", "gmp source", "listing gain", "estimated listing gain", "expected listing gain", "expected listing price", "estimated listing price", "kostak", "subject to sauda", "kostak rate"]);

/** Recognised IPO terms with no field in the existing IPO form (reported, never imported). */
const UNSUPPORTED_LABELS: Record<string, string> = {
  promoters: "Promoters", promoter: "Promoters", "promoter names": "Promoters", "promoters of the company": "Promoters",
  management: "Management", "key managerial personnel": "Management", directors: "Management",
  cin: "CIN", "drhp date": "DRHP date", "rhp date": "RHP date", "nse symbol": "NSE symbol", "bse code": "BSE code", "bse scrip code": "BSE code",
  "net issue": "Net issue", "net offer": "Net issue", "market maker portion": "Market maker reservation", "market maker shares offered": "Market maker reservation",
  "market maker reservation": "Market maker reservation", "market maker quota": "Market maker reservation",
  "registrar email": "Registrar email", "registrar website": "Registrar website", "registrar phone": "Registrar phone", "registrar contact": "Registrar contact",
  email: "Email", "e-mail": "Email", phone: "Phone", telephone: "Phone", website: "Website", "company website": "Website", "company email": "Email", "company phone": "Phone",
  "designated exchange": "Designated exchange", "designated stock exchange": "Designated exchange",
  "current ratio": "Current ratio", "interest coverage ratio": "Interest coverage ratio", "interest coverage": "Interest coverage ratio",
  "net worth": "Net worth", ebitda: "EBITDA", "reserves and surplus": "Reserves and surplus", "total borrowing": "Total borrowing", "total borrowings": "Total borrowing",
  "minimum investment at lower band": "Minimum investment at lower band", "minimum investment at lower price band": "Minimum investment at lower band",
  "cut-off time for upi mandate confirmation": "UPI mandate cut-off", "upi mandate cut-off": "UPI mandate cut-off",
  "anchor lock-in": "Anchor lock-in", "anchor lock in": "Anchor lock-in", "anchor bid date": "Anchor bid date",
  "employee shares offered": "Employee reservation", "share holding pre issue": "Total shares pre issue", "shareholding pre issue": "Total shares pre issue", "share holding post issue": "Total shares post issue", "shareholding post issue": "Total shares post issue", "total shares": "Total shares",
};

export type QuickPasteDuplicate = { field: QuickPasteField; options: { line: number; value: string; note?: string }[] };
export type QuickPasteUnsupported = { line: number; label: string; value: string; reason: string };
export type QuickPasteIssue = { field?: QuickPasteField; line?: number; message: string };
export type QuickPasteNote = { line: number; text: string };
export type QuickPasteResult = {
  values: Partial<Record<QuickPasteField, string>>;
  /** Explanatory "Note:" paragraphs from the source, shown for information only. */
  notes: QuickPasteNote[];
  sources: Partial<Record<QuickPasteField, number>>;
  found: QuickPasteField[];
  missing: QuickPasteField[];
  duplicates: QuickPasteDuplicate[];
  unsupported: QuickPasteUnsupported[];
  errors: QuickPasteIssue[];
  warnings: string[];
  info: string[];
};

/** Subscription figures: must be a number (e.g. "45.20x", "120 times"). */
const SUBSCRIPTION_FIELDS = new Set<QuickPasteField>(["subscription", "qibSubscription", "niiSubscription", "retailSubscription", "employeeSubscription", "shareholderSubscription"]);
/** Financial figures and ratios: must start with a number; "N/A" or explanations are left blank. */
const FINANCIAL_FIELDS = new Set<QuickPasteField>([
  "revenueFY2024", "revenueFY2025", "revenueFY2026", "profitFY2024", "profitFY2025", "profitFY2026", "totalAssetsFY2024", "totalAssetsFY2025", "totalAssetsFY2026",
  "marketCapPostIPO", "bookValue", "eps", "dilutedEPS", "peRatio", "industryPE", "pbRatio", "roe", "roce", "ronw", "patMargin", "ebitdaMargin", "debtToEquity",
  "revenueGrowth", "patGrowth", "peerRevenue", "peerPAT", "peerEPS", "peerPE", "peerMarketCap", "peerROE", "peerDebtEquity", "peerTotalAssets",
  ...([1, 2, 3] as const).flatMap((i) => PEER_METRICS.map((m) => `peer${i}${m}` as QuickPasteField)),
]);
/**
 * Unit of each figure field in the IPO form. Values are kept exactly (never multiplied or divided);
 * only the unit is written in the form's style, and a unit from a label or heading that does not
 * suit the field (e.g. "(₹ Cr)" on EPS, P/E or ROE) is never appended.
 */
type UnitGroup = "crore" | "perShare" | "ratio" | "percent";
const peerFields = (...metrics: (typeof PEER_METRICS)[number][]) => [
  ...metrics.map((m) => `peer${m}` as QuickPasteField),
  ...([1, 2, 3] as const).flatMap((i) => metrics.map((m) => `peer${i}${m}` as QuickPasteField)),
];
const UNIT_GROUPS: Record<UnitGroup, QuickPasteField[]> = {
  crore: ["issueSize", "freshIssue", "offerForSale", "anchorAllocation", "marketCapPostIPO",
    ...YEARS.flatMap((y) => [`revenueFY${y}`, `profitFY${y}`, `totalAssetsFY${y}`] as QuickPasteField[]),
    ...peerFields("Revenue", "PAT", "MarketCap", "TotalAssets")],
  perShare: ["eps", "dilutedEPS", "bookValue", "faceValue", ...peerFields("EPS")],
  ratio: ["peRatio", "industryPE", "pbRatio", "debtToEquity", ...peerFields("PE", "DebtEquity")],
  percent: ["roe", "roce", "ronw", "patMargin", "ebitdaMargin", "revenueGrowth", "patGrowth", "prePromoterHolding", "postPromoterHolding", ...peerFields("ROE", "RONW")],
};
const UNIT_GROUP = new Map<QuickPasteField, UnitGroup>(
  (Object.entries(UNIT_GROUPS) as [UnitGroup, QuickPasteField[]][]).flatMap(([group, fields]) => fields.map((f) => [f, group] as const)),
);
/** "306.72", "₹306.72 Cr", "Rs 10,553 crore", "69.76x", "26.67%" (non-negative plain figures only). */
const PLAIN_FIGURE = /^(₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(cr\.?|crores?|%|x|times)?$/i;
function withFieldUnit(group: UnitGroup, value: string, unitRaw: string): string {
  // A unit written on the value itself: "178.00 (₹ Cr)", "26.67 (%)". Kept as given if it does not suit the field.
  const paren = value.trim().match(/^(.*?)\s*\(([^)]*)\)$/);
  if (paren && PLAIN_FIGURE.test(paren[1].trim()) && /₹|\brs\b|inr|\bcr\b|crore|lakh|lac|%|\bx\b|times|million|\bmn\b|billion|\bbn\b/i.test(paren[2])) {
    const formatted = withFieldUnit(group, paren[1].trim(), paren[2].trim());
    return formatted === paren[1].trim() ? value : formatted;
  }
  const m = value.trim().match(PLAIN_FIGURE);
  if (!m) return value; // negatives, ranges, notes: unchanged, never given a unit
  const [, rupee, num, suffixRaw] = m;
  const suffix = (suffixRaw ?? "").toLowerCase().replace(/\.$/, "");
  const unit = unitRaw.toLowerCase();
  const unitCrore = /\bcr\b|crore/.test(unit);
  const unitScaled = /lakh|lac|million|\bmn\b|billion|\bbn\b|thousand/.test(unit);
  switch (group) {
    case "crore":
      if (suffix === "cr" || suffix.startsWith("crore")) return `₹${num} Cr`;
      if (!suffix && unitCrore) return `₹${num} Cr`;
      if (!suffix && !rupee && unitScaled) return `${value} (${unitRaw})`; // e.g. "(₹ Lakh)": kept as given, not converted
      return value;
    case "perShare":
      if (!suffix && !rupee && /₹|\brs\b|inr/.test(unit) && !unitCrore && !unitScaled) return `₹${num}`;
      return value;
    case "ratio":
      if (!suffix && !rupee && /^\(?\s*(?:x|times)\s*\)?$/.test(unit.trim())) return `${num}x`;
      return suffix === "times" ? `${num}x` : value;
    case "percent":
      if (!suffix && !rupee && unit.includes("%")) return `${num}%`;
      return value;
  }
}

/** A figure: optional sign/₹/Rs, a number, then only units or a parenthetical (no words such as "N/A", "loss"). */
const STRICT_NUMBER = /^[(\s]*[-−+]?\s*(?:₹|rs\.?|inr)?\s*[-−]?\d[\d,]*(?:\.\d+)?\s*(?:(?:lakh|lac|thousand|k)\s+)?(?:%|x|times|cr|crores?|lakhs?|lacs?|mn|million|bn|billion|shares?)?\.?\)?\s*(?:per\s+(?:equity\s+)?share)?\s*(?:\([^)]*\))?\s*$/i;
const EXPLANATORY = /\b(?:n\/?a|not\s+(?:applicable|available|meaningful|disclosed|yet|open)|nil|negative|loss|none)\b/i;
/** Units the IPO form expects for a field (shown as guidance in the admin preview). */
export const QUICK_PASTE_FIELD_HINTS: Partial<Record<QuickPasteField, string>> = {
  marketCapPostIPO: "₹ Crore — e.g. 189.92 means ₹189.92 Cr",
};
/** Notes / footnotes are informational text, not fields. */
const NOTE_LABEL = /^(?:\*+\s*)?(?:notes?|n\.?b\.?|disclaimer|remarks?|footnotes?)\b\s*(?:[:：.-]|\s[–—-]\s|$)/i;
const MISSING_VALUE = /^(?:-+|—|–|n\/?a|na|nil|none|tba|tbd|not available|not disclosed|to be announced|not applicable|\[\s*\.{3}\s*\]|\.{3})$/i;
const unwrap = (v: string) => v.trim().replace(/^[*_"“'`]+|[*_"”'`]+$/g, "").trim();
const BULLET = /^\s*(?:[-*•–▪●◦➢✓✔]|\(?\d+[.)]|\(?[a-z][.)]|[ivx]+[.)])\s+/i;
const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const TENTATIVE = /\(?\s*\btentative\b\s*\)?/gi;

/** Converts common Indian IPO date formats to ISO (the form's date inputs require YYYY-MM-DD). */
export function toISODate(raw: string): string | null {
  const v = raw.replace(TENTATIVE, " ").trim()
    .replace(/^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+/i, "")
    .replace(/(\d)(st|nd|rd|th)\b/gi, "$1").replace(/,/g, " ").replace(/\s+/g, " ").trim();
  let y: number, m: number, d: number;
  let match: RegExpMatchArray | null;
  if ((match = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [y, m, d] = [+match[1], +match[2], +match[3]];
  else if ((match = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) [d, m, y] = [+match[1], +match[2], +match[3]];
  else if ((match = v.match(/^(\d{1,2})[ -]([a-z]{3,9})\.?[ -](\d{4})$/i)) && MONTHS[match[2].slice(0, 3).toLowerCase()]) [d, m, y] = [+match[1], MONTHS[match[2].slice(0, 3).toLowerCase()], +match[3]];
  else if ((match = v.match(/^([a-z]{3,9})\.? (\d{1,2}) (\d{4})$/i)) && MONTHS[match[1].slice(0, 3).toLowerCase()]) [m, d, y] = [MONTHS[match[1].slice(0, 3).toLowerCase()], +match[2], +match[3]];
  else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** "Nov 24, 2026 to Nov 26, 2026" / "24 Nov – 26 Nov 2026" → [open, close] source strings. */
export function splitDateRange(value: string): [string, string] | null {
  const parts = value.replace(TENTATIVE, " ").split(/\s+(?:to|till|until|–|—|-)\s+/i).map((p) => p.trim()).filter(Boolean);
  if (parts.length !== 2) return null;
  const year = parts[1].match(/\b(20\d{2})\b/)?.[1];
  const first = year && !/\b20\d{2}\b/.test(parts[0]) ? `${parts[0]} ${year}` : parts[0];
  return [first, parts[1]];
}

/** Lowercase, drop markdown/units, keep meaningful qualifiers ("(Diluted)", "(Upper Band)", "(Post IPO)"), unify FY years. */
export function normalizeLabel(label: string) {
  let l = label.toLowerCase().replace(/[*_`]/g, "");
  const quals: string[] = [];
  l = l.replace(/\(([^)]*)\)/g, (_, inner: string) => {
    if (/\bdiluted\b/.test(inner)) quals.push("diluted");
    if (/\bupper\b/.test(inner)) quals.push("at upper band");
    if (/\blower\b/.test(inner)) quals.push("at lower band");
    if (!/\bdiluted\b/.test(inner)) {
      if (/\bpost\b/.test(inner)) quals.push("post ipo");
      else if (/\bpre\b/.test(inner)) quals.push("pre ipo");
    }
    const fy = inner.match(/fy\s*'?\d{2,4}/);
    return fy ? ` ${fy[0]} ` : " ";
  });
  l = l.replace(/\bpeer\s*[-#]?\s*([123])\b/g, "peer $1").replace(/\bs\s+hni\b/g, "s hni").replace(/&/g, " and ")
    .replace(/\bfy\s*'?(\d{2})\b/g, (_, yy) => `fy20${yy}`)
    .replace(/\bfy\s*(\d{4})\b/g, "fy$1")
    .replace(/\s*\/\s*/g, "/")
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/[.:,]+$/, "")
    .trim();
  if (quals.includes("diluted") && /^eps\b/.test(l)) l = l.replace(/^eps/, "diluted eps");
  for (const q of quals) if (q !== "diluted" && !l.includes(q)) l = `${l} ${q}`;
  return l.replace(/\s+/g, " ").trim();
}
const unitOf = (label: string) => label.match(/\(([^)]*(?:₹|rs\.?|cr|crore|lakh|lac|million|mn|bn|%|shares?)[^)]*)\)/i)?.[1]?.trim() ?? "";

const GLOBAL_LABELS = new Map<string, QuickPasteField>();
for (const field of QUICK_PASTE_FIELDS) for (const label of SPECS[field].labels) GLOBAL_LABELS.set(normalizeLabel(label), field);
const SORTED_LABELS = [...GLOBAL_LABELS.keys()].filter((l) => l.length >= 3).sort((a, b) => b.length - a.length);

const CATEGORY_FIELDS: Record<"subscription" | "reservation", Record<string, QuickPasteField>> = {
  subscription: {
    qib: "qibSubscription", qibs: "qibSubscription", "qualified institutional buyers": "qibSubscription",
    nii: "niiSubscription", hni: "niiSubscription", "nii/hni": "niiSubscription", "non institutional investors": "niiSubscription", "non-institutional investors": "niiSubscription",
    retail: "retailSubscription", rii: "retailSubscription", riis: "retailSubscription", "retail individual investors": "retailSubscription", "individual investors": "retailSubscription",
    "retail/individual": "retailSubscription", "retail/individual investors": "retailSubscription", "individual/retail": "retailSubscription",
    employee: "employeeSubscription", employees: "employeeSubscription", shareholder: "shareholderSubscription", shareholders: "shareholderSubscription",
    total: "subscription", overall: "subscription", "total subscription": "subscription",
  },
  reservation: {
    qib: "qibReservation", qibs: "qibReservation", "qualified institutional buyers": "qibReservation",
    nii: "niiReservation", hni: "niiReservation", "nii/hni": "niiReservation", "non institutional investors": "niiReservation", "non-institutional investors": "niiReservation",
    retail: "retailReservation", rii: "retailReservation", "retail individual investors": "retailReservation", "individual investors": "retailReservation",
    "retail/individual investors": "retailReservation", "retail/individual": "retailReservation", "individual/retail investors": "retailReservation",
    employee: "employeeReservation", employees: "employeeReservation", shareholder: "shareholderReservation", shareholders: "shareholderReservation",
  },
};
/** "QIB Shares Offered", "NII (HNI) Portion", "Retail Investors" → "qib" / "nii" / "retail". */
const categoryKey = (label: string) => {
  const key = normalizeLabel(label)
    .replace(/\b(?:shares? offered|portion|quota|reservation|category|subscription|subscribed|times|bids?)\b/g, " ")
    .replace(/\s+/g, " ").trim();
  return CATEGORY_FIELDS.subscription[key] ? key : key.replace(/ investors?$/, "");
};
const AMBIGUOUS_WITHOUT_CONTEXT = new Set(Object.keys(CATEGORY_FIELDS.subscription).filter((k) => k.split(" ").length === 1));
const DATE_RANGE_LABELS = new Set(["ipo date", "ipo dates", "issue date", "issue dates", "issue period", "bidding period", "bid period", "subscription period", "offer period", "ipo open-close date", "ipo opening and closing date"]);

/** Section names of the IPO admin form (and PEER 1/2/3 blocks). Always headings, never field values. */
const FORM_SECTIONS: Record<string, Context> = {
  "basic ipo information": null, subscription: "subscription", "drhp and rhp documents": "links", "ipo signal/risk data": null,
  "gmp history tracker": "gmp", "ipo details": null, "financial performance": "financial", "ipo market lot": "lots",
  "ipo reservation": "reservation", "promoter holding and anchor investors": null, "ipo fundamentals": null,
  "peer comparison": "peer", "peer 1": "peer1", "peer 2": "peer2", "peer 3": "peer3",
};
const formSectionKey = (t: string) => normalizeLabel(unwrap(t.replace(/^\s*#{1,6}\s*/, "")).replace(/[:：]$/, ""));
const isFormSection = (t: string) => Object.hasOwn(FORM_SECTIONS, formSectionKey(t));

function contextOf(heading: string): Context {
  const sectionKey = formSectionKey(heading);
  if (Object.hasOwn(FORM_SECTIONS, sectionKey)) return FORM_SECTIONS[sectionKey];
  const h = heading.toLowerCase();
  if (/promoter|management|key managerial|board of directors/.test(h) && !/holding/.test(h)) return "unsupported";
  if (/registrar/.test(h)) return "registrar";
  if (/\blinks?\b|source documents?|references?/.test(h)) return "links";
  if (/subscription/.test(h)) return "subscription";
  if (/reservation|quota|shares offered|share offered/.test(h)) return "reservation";
  if (/peer/.test(h)) return "peer";
  if (/financial|restated/.test(h)) return "financial";
  if (/\blot\b|application|investment/.test(h)) return "lots";
  return null;
}

/** Text fields where a table inside the section is kept as text (e.g. objects with amounts). */
const TABLE_TEXT_FIELDS = new Set<QuickPasteField>(["objectsOfIssue", "anchorDetails", "companyOverview", "businessModel"]);
const TABLE_ROW = /^\s*\|.*\|\s*$/;
/** Leading list numbering before a label: "1. ", "10) ", "(3) ". Never matches values such as "12.50" or "1. 5,000". */
const NUMBER_MARKER = /^\s*\(?\d{1,3}[.)]\s+(?=[A-Za-z*_#[])/;
const stripNumber = (t: string) => t.replace(NUMBER_MARKER, "");
/** Whether a value is acceptable for a field (used before a numbered line may end a list). */
function valueFitsField(field: QuickPasteField, value: string) {
  const v = value.trim();
  if (!v || MISSING_VALUE.test(v)) return true;
  const spec = SPECS[field];
  switch (spec.kind) {
    case "number": case "integer": return STRICT_NUMBER.test(v);
    case "date": return Boolean(toISODate(v.replace(TENTATIVE, "").trim()));
    case "enum": return (spec.options ?? []).some((o) => o.toLowerCase() === v.toLowerCase());
    case "url": return /^https?:\/\/\S+$/i.test(v);
    case "isin": return /^IN[A-Z0-9]{10}$/i.test(v);
    default: return true;
  }
}
/** Field kinds that accept the stacked "Label" (line) + "Value" (next line) format. */
const STACKED_VALUE_KINDS = new Set(["number", "integer", "date", "enum", "url", "isin"]);
const splitRow = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => unwrap(c));
const isSeparator = (cells: string[]) => cells.every((c) => /^:?-{2,}:?$/.test(c.replace(/\s/g, "")) || !c);
const GENERIC_HEADER = /^(?:particulars?|details?|items?|fields?|description|values?|kpi|kpis|metrics?|parameters?|category|categories|information|ipo details?|key|data|events?|dates?|schedule|timeline|activity|milestones?|s\.? ?no\.?|sr\.? ?no\.?|#|)$/i;
const yearOf = (cell: string) => {
  const c = cell.toLowerCase();
  const four = c.match(/(?:fy\s*)?(20\d{2})/); if (four) return +four[1];
  const two = c.match(/fy\s*'?(\d{2})\b|\b[a-z]{3}[-' ]?(\d{2})\b/); if (two) return 2000 + +(two[1] ?? two[2]);
  return null;
};

type Lookup =
  | { kind: "field"; field: QuickPasteField; tentative: boolean }
  | { kind: "yearly"; field: QuickPasteField; year: number; label: string }
  | { kind: "fyMissing"; label: string; year: number }
  | { kind: "range"; tentative: boolean }
  | { kind: "gmp" } | { kind: "unsupported"; reason: string } | { kind: "ambiguous" } | { kind: "unknown" };

const PEER_LABEL_METRIC: Record<string, "Name" | (typeof PEER_METRICS)[number]> = {
  "peer name": "Name", name: "Name", company: "Name", "company name": "Name", peer: "Name",
  revenue: "Revenue", "total revenue": "Revenue", "revenue from operations": "Revenue", pat: "PAT", profit: "PAT", "profit after tax": "PAT", "net profit": "PAT",
  eps: "EPS", "p/e": "PE", pe: "PE", "p/e ratio": "PE", "pe ratio": "PE", "market cap": "MarketCap", "market capitalisation": "MarketCap", "market capitalization": "MarketCap",
  roe: "ROE", ronw: "RONW", "debt/equity": "DebtEquity", "debt to equity": "DebtEquity", "d/e": "DebtEquity", "total assets": "TotalAssets",
  "debt equity": "DebtEquity", "debt equity ratio": "DebtEquity", "debt/equity ratio": "DebtEquity", "d/e ratio": "DebtEquity",
};

function lookupLabel(labelRaw: string, context: Context, value = ""): Lookup {
  let key = normalizeLabel(labelRaw);
  const tentative = /\btentative\b/.test(key);
  key = key.replace(/\btentative\b/g, "").replace(/\s+/g, " ").trim();
  if (context === "peer1" || context === "peer2" || context === "peer3") {
    const metric = PEER_LABEL_METRIC[key];
    if (metric) return { kind: "field", field: `${context}${metric}` as QuickPasteField, tentative };
  }
  if (context === "gmp") return { kind: "gmp" };
  if (context === "subscription" || context === "reservation") {
    const f = CATEGORY_FIELDS[context][categoryKey(key)];
    if (f) return { kind: "field", field: f, tentative };
    // In these sections "Market Maker" is reservation/subscription data unless the value is a name (no figures).
    if (key === "market maker" && value && !/\d/.test(value)) return { kind: "field", field: "marketMaker", tentative };
    if (/^market maker\b/.test(key)) return { kind: "unsupported", reason: `Market maker ${context}` };
  }
  if (context === "registrar") {
    if (["name", "registrar name", "company", "registrar"].includes(key)) return { kind: "field", field: "registrar", tentative };
    if (/email|e-mail|phone|website|contact|address|tel/.test(key)) return { kind: "unsupported", reason: `Registrar ${key}` };
  }
  if (DATE_RANGE_LABELS.has(key)) return { kind: "range", tentative };
  const direct = GLOBAL_LABELS.get(key);
  if (direct) return { kind: "field", field: direct, tentative };
  if (GMP_LABELS.has(key)) return { kind: "gmp" };
  if (UNSUPPORTED_LABELS[key]) return { kind: "unsupported", reason: UNSUPPORTED_LABELS[key] };
  const fyEnd = key.match(/^(.*?)\s*fy(\d{4})$/);
  const fyStart = key.match(/^fy(\d{4})\s+(.*)$/);
  const fy = fyEnd ? { base: fyEnd[1], year: +fyEnd[2] } : fyStart ? { base: fyStart[2], year: +fyStart[1] } : null;
  if (fy) {
    const { base, year } = fy;
    const baseField = GLOBAL_LABELS.get(base);
    if (baseField && !/FY\d{4}$/.test(baseField)) return { kind: "yearly", field: baseField, year, label: labelRaw.trim() };
    if (Object.values(FY_METRICS).some((w) => (w as readonly string[]).includes(base)) || TOTAL_INCOME.includes(base)) return { kind: "fyMissing", label: labelRaw.trim(), year };
  }
  if (AMBIGUOUS_WITHOUT_CONTEXT.has(key)) return { kind: "ambiguous" };
  return { kind: "unknown" };
}

export function parseIPOQuickPaste(raw: string): QuickPasteResult {
  const errors: QuickPasteIssue[] = [];
  const warnings: string[] = [];
  const info: string[] = [];
  const unsupported: QuickPasteUnsupported[] = [];
  const notes: QuickPasteNote[] = [];
  let note: QuickPasteNote | null = null;
  const closeNote = () => { if (note) { notes.push(note); note = null; } };
  let text = raw.replace(/\r\n?/g, "\n");
  let offset = 0;

  const start = text.search(/\[\s*IPOWEB\s+IPO\s*\]/i);
  if (start === -1) info.push("No [IPOWEB IPO] markers found; the whole text was parsed as a detailed IPO document.");
  else {
    offset = text.slice(0, text.indexOf("]", start) + 1).split("\n").length - 1;
    text = text.slice(text.indexOf("]", start) + 1);
    const end = text.search(/\[\s*\/\s*IPOWEB\s+IPO\s*\]/i);
    if (end === -1) info.push("[/IPOWEB IPO] end marker not found; parsed to the end of the text.");
    else text = text.slice(0, end);
  }

  type Candidate = { value: string; line: number; unit: string; note?: string; tentative?: boolean };
  const candidates = new Map<QuickPasteField, Candidate[]>();
  const add = (field: QuickPasteField, value: string, line: number, unit = "", note?: string, tentative = false) => {
    if (!value || !value.trim()) return;
    const list = candidates.get(field) ?? [];
    list.push({ value, line, unit, note, tentative });
    candidates.set(field, list);
  };
  const reportUnsupported = (label: string, value: string, line: number, reason: string) =>
    unsupported.push({ line, label: label.trim(), value: value.trim().slice(0, 300), reason });

  // Single-value ratio fields given per year (e.g. "Debt/Equity FY 2025"): latest year wins, others reported.
  const yearly = new Map<QuickPasteField, { year: number; value: string; line: number; label: string }[]>();
  // "Total Income" is used for revenue only when no Revenue value exists for that year.
  const totalIncome = new Map<Year, { value: string; line: number; unit: string; label: string }>();

  let context: Context = null;
  let headingUnit = "";
  type Open = { field: QuickPasteField; line: number; unit: string; lines: string[]; mode: "single" | "block" | "list" | "joined"; tentative: boolean; /** Opened by a stacked label line; waits across blank lines for its value. */ stacked?: boolean };
  let open: Open | null = null;
  let table: { rows: { cells: string[]; line: number }[]; context: Context; unit: string; into: Open | null } | null = null;
  let unsupportedSection: QuickPasteUnsupported | null = null;

  const closeOpen = () => {
    const o = open;
    if (!o) return;
    open = null;
    const value = o.mode === "single" ? o.lines.map((l) => l.trim()).filter(Boolean).join(" ")
      : o.mode === "joined" ? o.lines.map((l) => l.replace(BULLET, "").trim()).filter(Boolean).join(", ")
        : o.lines.join("\n").replace(/^\n+|\n+$/g, "");
    add(o.field, value, o.line, o.unit, undefined, o.tentative);
  };
  const closeUnsupportedSection = () => { if (unsupportedSection) { unsupported.push(unsupportedSection); unsupportedSection = null; } };

  const addLabelled = (look: Lookup, labelRaw: string, value: string, line: number, unit: string, note?: string) => {
    switch (look.kind) {
      case "field": add(look.field, value, line, unit, note, look.tentative || /\btentative\b/i.test(value)); return true;
      case "range": {
        const parts = splitDateRange(value);
        if (!parts) { errors.push({ line, message: `"${labelRaw.trim()}": could not split "${value}" into open and close dates.` }); return true; }
        add("openDate", parts[0], line, "", note, look.tentative || /tentative/i.test(value));
        add("closeDate", parts[1], line, "", note, look.tentative || /tentative/i.test(value));
        return true;
      }
      case "yearly": { const list = yearly.get(look.field) ?? []; list.push({ year: look.year, value, line, label: look.label }); yearly.set(look.field, list); return true; }
      case "fyMissing": reportUnsupported(labelRaw, value, line, `FY${look.year} is not in the IPO form (FY2024–FY2026 only)`); return true;
      case "gmp": reportUnsupported(labelRaw, value, line, "GMP data is not imported by Quick Paste"); return true;
      case "unsupported": reportUnsupported(labelRaw, value, line, `No ${look.reason} field in the IPO form`); return true;
      case "ambiguous": reportUnsupported(labelRaw, value, line, "Ambiguous category; place it under a Subscription or Reservation heading"); return true;
      default: return false;
    }
  };

  const metricOf = (label: string) => {
    const l = normalizeLabel(label).replace(/\s*(?:₹|rs\.?)\s*/g, " ").trim();
    for (const [metric, words] of Object.entries(FY_METRICS)) if ((words as readonly string[]).includes(l)) return metric as keyof typeof FY_METRICS;
    if (TOTAL_INCOME.includes(l)) return "totalIncome" as const;
    return null;
  };
  const putFinancial = (metric: keyof typeof FY_METRICS | "totalIncome", year: number, value: string, line: number, unit: string, label: string) => {
    if (!YEARS.includes(year as Year)) return reportUnsupported(`${label} FY${year}`, value, line, `FY${year} is not in the IPO form (FY2024–FY2026 only)`);
    if (metric === "totalIncome") { if (value.trim()) totalIncome.set(year as Year, { value, line, unit, label }); return; }
    add(`${metric}FY${year}` as QuickPasteField, value, line, unit);
  };

  const parseTable = (t: NonNullable<typeof table>) => {
    const rows = t.rows.filter((r) => !isSeparator(r.cells));
    if (!rows.length) return;
    // A table under an open text section (e.g. Objects of the Issue) is kept as text in that field.
    if (t.into) {
      t.into.lines.push(...rows.map((r) => r.cells.filter(Boolean).join(" | ")));
      open = t.into;
      return;
    }
    const header = rows[0].cells;
    const body = rows.slice(1);
    const h = header.map((c) => normalizeLabel(c));
    const col = (re: RegExp) => h.findIndex((c, i) => i > 0 && re.test(c));
    const ctx = t.context;
    const yearCols = header.map((c, i) => (i > 0 ? yearOf(c) : null));

    if (ctx === "financial" || (yearCols.filter(Boolean).length >= 2 && body.some((r) => metricOf(r.cells[0])))) {
      if (yearCols.some(Boolean)) { // rows = metrics, columns = years
        for (const row of body) {
          const label = row.cells[0] ?? "";
          const metric = metricOf(label);
          const unit = unitOf(label) || unitOf(header[0]) || t.unit;
          if (metric) { row.cells.forEach((cell, i) => { if (i > 0 && yearCols[i]) putFinancial(metric, yearCols[i]!, cell, row.line, unitOf(header[i]) || unit, label); }); continue; }
          const look = lookupLabel(label, null);
          if (look.kind === "field" && !/FY\d{4}$/.test(look.field)) { // single-value ratio by year → latest year
            row.cells.forEach((cell, i) => { if (i > 0 && yearCols[i] && cell) { const list = yearly.get(look.field) ?? []; list.push({ year: yearCols[i]!, value: cell, line: row.line, label }); yearly.set(look.field, list); } });
            continue;
          }
          reportUnsupported(label, row.cells.slice(1).map((c, i) => `${header[i + 1]}: ${c}`).join("; "), row.line, look.kind === "unsupported" ? `No ${look.reason} field in the IPO form` : "No matching financial field in the IPO form");
        }
      } else { // rows = years, columns = metrics
        const metrics = header.map((c, i) => (i > 0 ? metricOf(c) : null));
        for (const row of body) {
          const year = yearOf(row.cells[0] ?? "");
          if (!year) { reportUnsupported(row.cells[0] ?? "", row.cells.slice(1).join(" | "), row.line, "Financial row without a financial year"); continue; }
          row.cells.forEach((cell, i) => {
            if (i === 0) return;
            if (metrics[i]) putFinancial(metrics[i]!, year, cell, row.line, unitOf(header[i]) || t.unit, header[i]);
            else if (cell) reportUnsupported(`${header[i]} FY${year}`, cell, row.line, "No matching financial field in the IPO form");
          });
        }
      }
      return;
    }
    if (ctx === "gmp") {
      reportUnsupported("GMP history", rows.map((r) => r.cells.join(" | ")).join("\n"), rows[0].line, "GMP data is not imported by Quick Paste");
      return;
    }
    if (ctx === "peer") {
      const cols: Record<(typeof PEER_METRICS)[number], number> = {
        Revenue: col(/revenue|income/), PAT: col(/pat|profit/), EPS: col(/^eps|earnings/), PE: col(/p\/e|^pe\b/), MarketCap: col(/market cap/),
        ROE: col(/^roe/), RONW: col(/ronw/), DebtEquity: col(/debt/), TotalAssets: col(/assets/),
      };
      const name = (candidates.get("name")?.[0]?.value ?? "").toLowerCase().replace(/\b(?:limited|ltd\.?)\b/g, "").trim();
      let peerIndex = 0;
      for (const row of body) {
        const company = row.cells[0] ?? "";
        const lc = company.toLowerCase().replace(/\b(?:limited|ltd\.?)\b/g, "").trim();
        const isIPO = /\(ipo\)|this ipo|^ipo$|issuer/i.test(company) || Boolean(name && lc.length > 3 && (lc.includes(name) || name.includes(lc)));
        if (isIPO) {
          for (const [metric, i] of Object.entries(cols)) {
            if (i < 0 || !row.cells[i]) continue;
            if (metric === "RONW") { reportUnsupported(`${company} RONW`, row.cells[i], row.line, "The IPO row has no RONW peer field (use RONW in Key Ratios)"); continue; }
            add(`peer${metric}` as QuickPasteField, row.cells[i], row.line, unitOf(header[i]) || t.unit);
          }
          continue;
        }
        peerIndex += 1;
        if (peerIndex > 3) { reportUnsupported(company, row.cells.slice(1).join(" | "), row.line, "The IPO form supports 3 peers"); continue; }
        add(`peer${peerIndex}Name` as QuickPasteField, company, row.line);
        for (const [metric, i] of Object.entries(cols)) if (i >= 0 && row.cells[i]) add(`peer${peerIndex}${metric}` as QuickPasteField, row.cells[i], row.line, unitOf(header[i]) || t.unit);
      }
      return;
    }
    if (ctx === "lots") {
      const lots = col(/lot/), shares = col(/share|qty|quantity/), amount = col(/amount|investment|₹|rs/);
      for (const row of body) {
        const c = (row.cells[0] ?? "").toLowerCase();
        const max = /\bmax/.test(c);
        const key = /retail|individual|\brii\b/.test(c) ? (max ? "retailMax" : "retailMin")
          : /s-?hni|small|s-?nii/.test(c) && !max ? "sHni" : /b-?hni|big|b-?nii/.test(c) && !max ? "bHni" : null;
        if (!key) { reportUnsupported(row.cells[0] ?? "", row.cells.slice(1).join(" | "), row.line, "No matching lot-size field in the IPO form"); continue; }
        if (lots >= 0) add(`${key}Lot` as QuickPasteField, row.cells[lots], row.line);
        if (shares >= 0) add(`${key}Shares` as QuickPasteField, row.cells[shares], row.line);
        if (amount >= 0) add(`${key}Amount` as QuickPasteField, row.cells[amount], row.line, unitOf(header[amount]) || t.unit);
      }
      return;
    }
    if (ctx === "subscription" || ctx === "reservation") {
      const preferred = ctx === "subscription" ? col(/subscri|times|\bx\b|day ?3|overall/) : col(/reserv|%|share|quota|allocation|offered/);
      const vc = preferred > 0 ? preferred : header.length - 1;
      for (const row of body) {
        const field = CATEGORY_FIELDS[ctx][categoryKey(row.cells[0] ?? "")];
        if (!field) {
          const marketMaker = /^market maker/i.test(row.cells[0] ?? "");
          reportUnsupported(row.cells[0] ?? "", row.cells[vc] ?? "", row.line, marketMaker ? `No Market maker ${ctx} field in the IPO form` : `No matching ${ctx} field in the IPO form`);
          continue;
        }
        add(field, row.cells[vc] ?? "", row.line, unitOf(header[vc]) || t.unit);
      }
      return;
    }
    // Key/value table (any heading): first column is the label. A non-generic header row is data too.
    const headerIsTitles = GENERIC_HEADER.test(header[0] ?? "") || header.every((c) => GENERIC_HEADER.test(c)) ||
      (header.length > 2 && header.slice(1).some((c) => /\b(?:pre|post|value|details?|fy|20\d{2})\b/i.test(c)));
    const dataRows = headerIsTitles ? body : rows; // 2-column key/value tables often have no header row
    const valueHeaders = dataRows === body ? header : [];
    for (const row of dataRows) {
      const label = row.cells[0] ?? "";
      if (!label) continue;
      const cells = row.cells.slice(1).map((c, i) => ({ value: c, note: valueHeaders[i + 1] }));
      const values = cells.filter((c) => c.value);
      if (!values.length) continue;
      const look = lookupLabel(label, ctx);
      if (look.kind === "unknown") { reportUnsupported(label, values.map((v) => v.value).join(" | "), row.line, "Unrecognised label; no matching field in the IPO form"); continue; }
      for (const v of values.length > 1 && look.kind === "field" ? values : [{ value: values.map((x) => x.value).join(" "), note: undefined }]) {
        addLabelled(look, label, v.value, row.line, unitOf(label) || t.unit, values.length > 1 ? v.note : undefined);
      }
    }
  };
  const closeTable = () => { if (table) { const t = table; table = null; parseTable(t); } };

  const setHeading = (heading: string, lineNo: number) => {
    closeOpen();
    closeUnsupportedSection();
    context = contextOf(heading);
    headingUnit = unitOf(heading);
    if (context === "unsupported") unsupportedSection = { line: lineNo, label: heading, value: "", reason: "The IPO form has no field for this section" };
  };

  const isHeadingText = (t: string) => {
    if (isFormSection(t)) return true;
    const words = t.split(/\s+/).length;
    if (words > 7 || /[.:;?!]$/.test(t) || /\d{3,}/.test(t)) return false;
    const key = normalizeLabel(t).replace(/\btentative\b/g, "").trim();
    const field = GLOBAL_LABELS.get(key);
    if (/\bipo\b/i.test(t) && /(?:\bipo|details?|information|overview|review)$/i.test(t)) return true;
    return Boolean((field && ["block", "list", "text"].includes(SPECS[field].kind)) || contextOf(t) || /^(?:ipo|issue|important|key|tentative|company|offer|valuation)\b.*\b(?:details?|information|timeline|dates?|ratios?|kpis?|highlights?|structure|summary)$/i.test(t));
  };

  const lines = text.split("\n");
  const skipLines = new Set<number>(); // value lines already consumed by a stacked unsupported label
  /** Next non-empty line after `index` (stacked "Label" / "Value" format). */
  const nextText = (index: number) => {
    for (let j = index + 1; j < lines.length; j++) { const t = lines[j].replace(/\u00a0/g, " ").trim(); if (t) return { text: t, index: j }; }
    return null;
  };
  /** A line that can be the value of a stacked label: not a label, section or heading itself. */
  const looksLikeValue = (raw: string) => {
    const t = stripNumber(raw);
    return t === raw.trim() && !/^\s*(?:#{1,6}\s|\[|\|)/.test(t) && !isFormSection(t) && !/[:：]\s*\S/.test(t) && lookupLabel(unwrap(t.replace(BULLET, "")), context).kind === "unknown" && t.split(/\s+/).length <= 12;
  };
  /** After a stacked value: a label, heading, numbered line, blank or end means the value was a single line. */
  const singleLineValue = (valueIndex: number) => {
    const after = nextText(valueIndex);
    return !after || !looksLikeValue(after.text) || /^\s*(?:#{1,6}\s|\[)/.test(after.text);
  };
  /** Multi-line text section a label names (Company Overview, Business, Objects, Strengths, Risks…). */
  const sectionFieldOf = (label: string): QuickPasteField | null => {
    const look = lookupLabel(unwrap(label), context);
    return look.kind === "field" && ["block", "list"].includes(SPECS[look.field].kind) ? look.field : null;
  };
  /** Whether a numbered line is the next item of the open field's own numbered list. */
  const continuesNumbering = (o: Open, numbered: string) => {
    const n = Number(numbered.match(/^\s*\(?(\d{1,3})[.)]/)?.[1]);
    const last = [...o.lines].reverse().map((l) => l.match(/^\s*\(?(\d{1,3})[.)]\s/)?.[1]).find(Boolean);
    return last !== undefined && n === Number(last) + 1;
  };
  lines.forEach((rawLine, index) => {
    if (skipLines.has(index)) return;
    const lineNo = index + 1 + offset;
    let line = rawLine.replace(/ /g, " ");

    if (TABLE_ROW.test(line)) {
      if (!table) {
        let into: Open | null = null;
        const o = open as Open | null;
        if (o && o.mode === "block" && TABLE_TEXT_FIELDS.has(o.field)) { into = o; open = null; }
        else if (o?.field === "financials" && o.lines.every((l) => !l.trim())) { open = null; context = "financial"; }
        else closeOpen();
        table = { rows: [], context, unit: headingUnit, into };
      }
      table.rows.push({ cells: splitRow(line), line: lineNo });
      return;
    }
    closeTable();

    // Leading list numbering ("1. IPO Name: …") is removed before label matching. Inside an open
    // multi-line field (Strengths, Risks, Objects…) a numbered line is list content, unless it is a
    // known field label with a value valid for that field ("11. Registrar: KFin Technologies").
    if (NUMBER_MARKER.test(line)) {
      const stripped = stripNumber(line);
      const inText = open !== null && (open as Open).mode !== "single";
      const colonAt = stripped.match(/^\s*[*_]*\s*([A-Za-z][A-Za-z0-9 /&().,%+'’₹-]{0,80}?)\s*[*_]*\s*[:：]\s*(.*)$/);
      const look = colonAt ? lookupLabel(colonAt[1], context, unwrap(colonAt[2])) : null;
      // Only when what follows the number is a label: "Label: value", a known label on its own line, or a form section.
      const isLabelLine = Boolean(colonAt) || isFormSection(stripped) || lookupLabel(unwrap(stripped.trim()), context).kind !== "unknown";
      // "4. Objects of the Issue:" / "5. Strengths" inside Business: a new section, unless the number
      // continues the open list's own numbering ("3. Business: …" as the third risk stays a risk).
      const section = sectionFieldOf(colonAt ? colonAt[1] : stripped.trim().replace(/[:：]$/, ""));
      const sectionValue = colonAt ? unwrap(colonAt[2]) : "";
      const newSection = inText && section !== null && section !== (open as Open).field && (!sectionValue || !continuesNumbering(open as Open, line));
      if (isLabelLine && (!inText || newSection || (section === null && look?.kind === "field" && unwrap(colonAt![2]) && valueFitsField(look.field, unwrap(colonAt![2]))))) line = stripped;
    }

    const trimmed = line.trim();
    // A stacked field takes exactly one value line; never append the next label or text to it.
    if (trimmed && open && (open as Open).stacked && (open as Open).lines.some((l) => l.trim())) closeOpen();
    // A section label on its own line ("Company Overview", "Objects of the Issue:") ends a one-line
    // field that already has its value; it is never appended to that value.
    if (open && (open as Open).mode === "single" && (open as Open).lines.some((l) => l.trim()) && !/[:：]\s*\S/.test(trimmed)) {
      const bare = unwrap(trimmed.replace(/^\s*#{1,6}\s*/, "")).replace(/[:：]$/, "");
      if (isFormSection(bare) || sectionFieldOf(bare)) closeOpen();
    }
    // Standalone "Note: …" paragraphs and "*footnotes" are informational, not fields.
    const insideTextField = open !== null && (open as Open).mode !== "single";
    if (!insideTextField && (NOTE_LABEL.test(trimmed) || /^\*[^\s*]/.test(trimmed))) {
      closeOpen();
      closeNote();
      note = { line: lineNo, text: trimmed };
      return;
    }
    if (note) {
      const n = note as QuickPasteNote;
      const colonLabel = trimmed.match(/^([A-Za-z][^:：]{0,80})[:：]/)?.[1];
      const startsSomething = /^\s*(?:#{1,6}\s|\[)/.test(line) || (colonLabel && lookupLabel(colonLabel, context).kind !== "unknown");
      if (trimmed && !startsSomething) { n.text += `\n${trimmed}`; return; }
      closeNote();
    }
    if (!trimmed) {
      if (open && (open as Open).mode === "single" && (open as Open).stacked && (open as Open).lines.every((l) => !l.trim())) return; // still waiting for the stacked value
      if (open && (open as Open).mode === "single") closeOpen();
      else if (open) (open as Open).lines.push("");
      return;
    }

    // Stacked format: a line that is exactly a known single-value label ("ROE", "P/E Ratio",
    // "Market Cap (Post IPO)") with its value on the next line. Text/list/block labels keep their
    // existing heading behaviour; form section names and "## headings" stay headings.
    const stackedOK = !/[:：]/.test(trimmed) && !/^\s*(?:#{1,6}\s|\[)/.test(line) && !(open && (open as Open).mode !== "single") && !isFormSection(trimmed) && !BULLET.test(line);
    const next = stackedOK ? nextText(index) : null;
    if (next && looksLikeValue(next.text)) {
      const bare = unwrap(trimmed);
      const look = lookupLabel(bare, context);
      const singleText = SPECS[look.kind === "field" ? look.field : "name"].kind === "text" && look.kind === "field" && !BULLET.test(next.text) && singleLineValue(next.index);
      if (look.kind === "field" && (STACKED_VALUE_KINDS.has(SPECS[look.field].kind) || singleText)) {
        closeOpen();
        closeUnsupportedSection();
        const kind = SPECS[look.field].kind;
        open = { field: look.field, line: lineNo, unit: unitOf(bare) || (["number", "integer"].includes(kind) ? headingUnit : ""), lines: [], mode: "single", tentative: look.tentative, stacked: true };
        return;
      }
      // An unknown label followed by a numeric value: one clear unsupported field (not two "text" lines).
      const awaiting = open !== null && (open as Open).mode === "single" && (open as Open).lines.every((l) => !l.trim());
      if (look.kind === "unknown" && !awaiting && !(open && (open as Open).mode !== "single") && !unsupportedSection && (STRICT_NUMBER.test(next.text) || MISSING_VALUE.test(next.text))
        && /^[A-Za-z][A-Za-z0-9 /&().,%+'’₹-]{1,60}$/.test(bare) && bare.split(/\s+/).length <= 6) {
        closeOpen(); // the previous field's value is complete; never append this label to it
        reportUnsupported(bare, next.text, lineNo, "Unrecognised label; no matching field in the IPO form");
        skipLines.add(next.index);
        return;
      }
    }

    const awaitingValue = open !== null && (open as Open).mode === "single" && (open as Open).lines.every((l) => !l.trim());
    // Headings: "## X", "[X]", "**X**", ALL-CAPS line, or a short Title-Case section name.
    const explicit = line.match(/^\s*#{1,6}\s*(.+?)\s*#*\s*$/)?.[1] ?? line.match(/^\s*\[\s*([^\]/][^\]]*)\]\s*$/)?.[1] ?? line.match(/^\s*\*\*\s*([^*:]+?)\s*\*\*:?\s*$/)?.[1];
    // "Peer Name:" / "Revenue:" with no value are field labels, not section headings.
    const emptyFieldLabel = /[:：]$/.test(trimmed) && !isFormSection(trimmed) && lookupLabel(trimmed.replace(/[:：]$/, ""), context).kind === "field";
    const caps = !awaitingValue && !emptyFieldLabel && /^[A-Z0-9 &/()'’,.-]{3,60}$/.test(trimmed) && /[A-Z]{3}/.test(trimmed) && (!open || isHeadingText(trimmed));
    const titled = !awaitingValue && !emptyFieldLabel && !explicit && !caps && !/[:：]./.test(trimmed) && !/\t|\s{2,}/.test(trimmed) && (!open || (open as Open).mode !== "single") && isHeadingText(trimmed.replace(/:$/, "")) && !BULLET.test(line);
    const formSection = isFormSection(trimmed) && !/[:：]\s*\S/.test(trimmed.replace(/^\s*#{1,6}\s*/, ""));
    const headingText = explicit ?? (formSection || caps || titled ? trimmed.replace(/:$/, "") : null);
    if (headingText) {
      const heading = unwrap(headingText).replace(/:$/, "");
      const key = normalizeLabel(heading).replace(/\btentative\b/g, "").trim();
      const field = GLOBAL_LABELS.get(key);
      const kind = field ? SPECS[field].kind : null;
      if (field && (kind === "block" || kind === "list" || kind === "text") && !contextOf(heading) && !isFormSection(heading)) {
        setHeading("", lineNo);
        open = { field, line: lineNo, unit: "", lines: [], mode: kind === "text" ? "joined" : kind, tentative: false };
        return;
      }
      // A document title such as "Acme Ltd IPO Details" names the IPO when no name label is given.
      const title = heading.match(/^(.+?)\s+(?:sme\s+)?ipo\b(?:\s+(?:details?|information|overview|review|analysis|data))?$/i);
      if (title && !isFormSection(heading) && !candidates.has("name") && lineNo - offset <= 3 && !/^(?:the|about|upcoming|sme|mainboard)$/i.test(title[1])) add("name", title[1], lineNo, "", "From the document title");
      setHeading(heading, lineNo);
      return;
    }

    // "Label: value" (markdown tolerant)…
    let labelRaw: string | null = null;
    let value = "";
    const colon = line.match(/^\s*(?:[-*•]\s+)?[*_]*\s*([A-Za-z][A-Za-z0-9 /&().,%+'’₹-]{0,80}?)\s*[*_]*\s*[:：]\s*[*_]*\s*(.*)$/);
    if (colon && !(/^https?$/i.test(colon[1].trim()) && colon[2].startsWith("//"))) { labelRaw = colon[1]; value = unwrap(colon[2]); }
    // …or "Label<TAB>value", "Label   value", "Label – value", "Face Value ₹10" (known labels only).
    if (!labelRaw && !(open && (open as Open).mode !== "single")) {
      const tab = line.match(/^\s*([^\t]{2,80}?)\s*(?:\t+|\s{2,}|\s[–—-]\s)\s*(.+)$/);
      if (tab && lookupLabel(tab[1], context).kind !== "unknown") { labelRaw = tab[1]; value = unwrap(tab[2]); }
      else {
        const lower = normalizeLabel(trimmed.replace(BULLET, ""));
        const known = SORTED_LABELS.find((l) => lower.startsWith(`${l} `) && /^[^a-z]/i.test(lower.slice(l.length + 1)));
        if (known) {
          const words = known.split(" ").length;
          const parts = trimmed.replace(BULLET, "").split(/\s+/);
          labelRaw = parts.slice(0, words).join(" ");
          value = unwrap(parts.slice(words).join(" "));
        }
      }
    }

    if (labelRaw !== null) {
      const look = lookupLabel(labelRaw, context, value);
      const headingContext = !value ? contextOf(labelRaw) : null;
      const isBlockField = look.kind === "field" && ["block", "list"].includes(SPECS[look.field].kind);
      // An empty label opens a section only if it is not itself a field ("Peer Name:" stays a field) or is a form section name.
      const opensSection = headingContext && !isBlockField && (look.kind !== "field" || isFormSection(labelRaw));
      if (opensSection && !(open && (open as Open).mode !== "single")) { setHeading(labelRaw, lineNo); return; }
      if (look.kind === "field") {
        closeOpen();
        const kind = SPECS[look.field].kind;
        open = { field: look.field, line: lineNo, unit: unitOf(labelRaw) || (["number", "integer"].includes(kind) ? headingUnit : ""), lines: value ? [value] : [], mode: kind === "block" || kind === "list" ? kind : "single", tentative: look.tentative || /tentative/i.test(value) };
        return;
      }
      if (look.kind !== "unknown" && !(open && (open as Open).mode !== "single" && look.kind === "ambiguous")) {
        closeOpen();
        addLabelled(look, labelRaw, value, lineNo, unitOf(labelRaw));
        return;
      }
      if (!(open && (open as Open).mode !== "single")) {
        closeOpen();
        if (unsupportedSection) { (unsupportedSection as QuickPasteUnsupported).value += `${(unsupportedSection as QuickPasteUnsupported).value ? "\n" : ""}${trimmed}`; return; }
        reportUnsupported(labelRaw, value, lineNo, "Unrecognised label; no matching field in the IPO form");
        return;
      }
    }

    if (open) { const o = open as Open; o.lines.push(o.mode === "single" ? trimmed : rawLine.trimEnd()); return; }
    if (unsupportedSection) { (unsupportedSection as QuickPasteUnsupported).value += `${(unsupportedSection as QuickPasteUnsupported).value ? "\n" : ""}${trimmed}`; return; }
    if (context === "registrar" && !candidates.has("registrar")) { add("registrar", trimmed.replace(BULLET, ""), lineNo); return; }
    if (context === "financial") { open = { field: "financials", line: lineNo, unit: "", lines: [rawLine.trimEnd()], mode: "block", tentative: false }; return; }
    reportUnsupported("(text)", trimmed, lineNo, "Text outside any recognised label or section");
  });
  closeTable();
  closeOpen();
  closeNote();
  closeUnsupportedSection();

  // Revenue fallback from Total Income; latest-year value for single-value ratios.
  for (const [year, ti] of totalIncome) {
    const field = `revenueFY${year}` as QuickPasteField;
    if (candidates.has(field)) reportUnsupported(`${ti.label} FY${year}`, ti.value, ti.line, "Total income not imported because a Revenue value exists for this year");
    else add(field, ti.value, ti.line, ti.unit, "Total income");
  }
  for (const [field, list] of yearly) {
    const latest = Math.max(...list.map((l) => l.year));
    for (const item of list) {
      if (item.year === latest) add(field, item.value, item.line, "", `FY${item.year}`);
      else reportUnsupported(/fy\s*'?\d/i.test(item.label) ? item.label : `${item.label} FY${item.year}`, item.value, item.line, `The form stores one ${field} value; FY${latest} was used`);
    }
  }

  // Validate every candidate; identical values merge, conflicting values become duplicates to resolve.
  const values: Partial<Record<QuickPasteField, string>> = {};
  const sources: Partial<Record<QuickPasteField, number>> = {};
  const duplicates: QuickPasteDuplicate[] = [];
  for (const field of QUICK_PASTE_FIELDS) {
    const list = candidates.get(field);
    if (!list) continue;
    const valid: { line: number; value: string; note?: string }[] = [];
    for (const c of list) {
      const result = validate(field, c);
      if (result === null) continue;
      if ("blank" in result) { info.push(`${field} (line ${c.line}): "${short(c.value)}" is not a number; the field was left blank.`); continue; }
      if ("error" in result) { errors.push({ field, line: c.line, message: result.error }); continue; }
      if (c.tentative && SPECS[field].kind === "date") info.push(`${field} (line ${c.line}) is marked tentative in the source; the date was imported, but the IPO form has no tentative flag.`);
      if (!valid.some((v) => v.value === result.value)) valid.push({ line: c.line, value: result.value, note: c.note });
    }
    if (valid.length === 1) { values[field] = valid[0].value; sources[field] = valid[0].line; }
    else if (valid.length > 1) duplicates.push({ field, options: valid });
  }

  if (!values.name && !duplicates.some((d) => d.field === "name")) errors.push({ field: "name", message: "IPO Name is required." });
  const order: QuickPasteField[] = ["openDate", "closeDate", "allotmentDate", "refundDate", "dematCreditDate", "listingDate"];
  const dated = order.filter((f) => values[f]);
  for (let i = 1; i < dated.length; i += 1) {
    if (values[dated[i]]! < values[dated[i - 1]]!) warnings.push(`${dated[i]} (${values[dated[i]]}) is before ${dated[i - 1]} (${values[dated[i - 1]]}); please check the dates.`);
  }

  const resolvedOrPending = (f: QuickPasteField) => values[f] !== undefined || duplicates.some((d) => d.field === f);
  return {
    values, sources, notes,
    found: QUICK_PASTE_FIELDS.filter((f) => values[f] !== undefined),
    missing: QUICK_PASTE_FIELDS.filter((f) => !resolvedOrPending(f) && !errors.some((e) => e.field === f)),
    duplicates, unsupported, errors, warnings: [...new Set(warnings)], info: [...new Set(info)],
  };
}

const short = (v: string) => (v.length > 80 ? `${v.slice(0, 80)}…` : v);

function validate(field: QuickPasteField, c: { value: string; unit: string }): { value: string } | { error: string } | { blank: true } | null {
  const spec: Spec = SPECS[field];
  let value = spec.kind === "block" || spec.kind === "list" ? c.value.trim() : unwrap(c.value);
  if (!value || MISSING_VALUE.test(value)) return null; // explicitly unavailable → leave empty
  const unitGroup = UNIT_GROUP.get(field);
  if (unitGroup) value = withFieldUnit(unitGroup, value, c.unit);
  else if (c.unit && !value.toLowerCase().includes(c.unit.toLowerCase()) && /^[\d.,\s₹%x()-]+$/i.test(value)) value = `${value} (${c.unit})`;
  switch (spec.kind) {
    case "date": {
      const iso = toISODate(value);
      return iso ? { value: iso } : { error: `${field}: "${value}" is not a valid date.` };
    }
    case "url": {
      const markdown = value.match(/\]\((https?:\/\/[^)\s]+)\)/i)?.[1];
      const url = markdown ?? value.match(/https?:\/\/[^\s<>()"']+/i)?.[0]?.replace(/[.,;]+$/, "");
      try { if (!url || !/^https?:$/.test(new URL(url).protocol)) throw new Error(); } catch { return { error: `${field}: "${value.slice(0, 80)}" is not a valid http(s) URL.` }; }
      if (field === "growwIPOUrl") {
        const u = new URL(url!);
        if (u.protocol !== "https:" || !/^(www\.)?groww\.in$/.test(u.hostname) || !u.pathname.startsWith("/ipo/")) return { error: "growwIPOUrl must be an official https://groww.in/ipo/... URL (server rule)." };
      }
      return { value: url! };
    }
    case "text":
      if (field === "marketMaker" && (/^[\d,.\s₹%()]+(?:shares?)?[\d,.\s₹%()]*$/i.test(value) || /^\d[\d,]*\s*shares?\b/i.test(value))) {
        return { error: `marketMaker: "${value}" looks like market maker reservation data, not a market maker name. Reservation data has no field in the IPO form.` };
      }
      return { value };
    case "enum": {
      const v = value.trim().toUpperCase().replace(/\s+/g, " ").replace(/\s+IPO$/, "");
      const option = spec.options!.find((o) => o === v);
      return option ? { value: option } : { error: `${field}: "${value}" is not one of ${spec.options!.join(", ")}.` };
    }
    case "isin": {
      const isin = parseISINInput(value);
      return isin === "INVALID" || isin === "EMPTY" ? { error: `isin: "${value}" is not a valid ISIN (12 characters, e.g. INE…, with a correct check digit).` } : { value: isin };
    }
    case "integer":
    case "number":
      if (SUBSCRIPTION_FIELDS.has(field) && !STRICT_NUMBER.test(value)) {
        return { error: `${field}: "${value}" is not a subscription figure. If bidding has not started yet, leave this field blank and update it once subscription data is available.` };
      }
      if (FINANCIAL_FIELDS.has(field) && !STRICT_NUMBER.test(value)) {
        if (EXPLANATORY.test(value) || !/\d/.test(value)) return { blank: true };
        return { error: `${field}: "${value}" is not a plain number.` };
      }
      if (!/\d/.test(value)) return { error: `${field}: "${value}" has no numeric value.` };
      if (spec.kind === "integer" && /^\D*\d[\d,]*\.\d/.test(value)) return { error: `${field}: "${value}" should be a whole number.` };
      return { value };
    case "list": {
      // One item per line; wrapped continuation lines are joined to their item so text is not cut.
      const items: string[] = [];
      for (const raw of value.split("\n")) {
        const line = raw.trim();
        if (!line) continue;
        if (BULLET.test(raw) || !items.length) items.push(line.replace(BULLET, "").trim());
        else items[items.length - 1] = `${items[items.length - 1]} ${line}`;
      }
      return { value: items.join("\n") };
    }
    default:
      return { value };
  }
}

/** Starter template shown in the admin (labels the parser recognises). */
export const QUICK_PASTE_TEMPLATE = `[IPOWEB IPO]
IPO Name:
IPO Type: MAINBOARD
Status: UPCOMING
Exchange: NSE, BSE
Issue Type: Book Built Issue
Price Band:
Face Value:
Lot Size:
Minimum Investment:
Issue Size:
Fresh Issue:
Offer for Sale:

## Important Dates
Open Date:
Close Date:
Allotment Date:
Refund Date:
Demat Credit Date:
Listing Date:

## Lot Size
| Application | Lots | Shares | Amount |
|---|---|---|---|
| Retail (Min) |  |  |  |
| Retail (Max) |  |  |  |
| S-HNI (Min) |  |  |  |
| B-HNI (Min) |  |  |  |

## Reservation
| Category | Shares Offered |
|---|---|
| QIB |  |
| NII |  |
| Retail |  |

## Subscription
| Category | Subscription (x) |
|---|---|
| QIB |  |
| NII |  |
| Retail |  |
| Employee |  |
| Total |  |

## Financials
| Period | Revenue | PAT | Total Assets |
|---|---|---|---|
| FY2024 |  |  |  |
| FY2025 |  |  |  |
| FY2026 |  |  |  |

## Key Ratios
Market Cap (Post IPO):
EPS:
P/E Ratio:
P/B Ratio:
ROE:
ROCE:
RONW:
PAT Margin:
EBITDA Margin:
Debt to Equity:
Pre IPO Promoter Holding:
Post IPO Promoter Holding:

Company Overview:

Business Model:

Objects of the Issue:

Strengths:
-

Risks:
-

Debt Risk: LOW
Business Risk: MEDIUM
Valuation: FAIR

## Peer Comparison
| Company | Revenue | PAT | EPS | P/E | Market Cap | ROE | RONW | Debt/Equity | Total Assets |
|---|---|---|---|---|---|---|---|---|---|
| (IPO) |  |  |  |  |  |  |  |  |  |
| Peer 1 |  |  |  |  |  |  |  |  |  |

Registrar:
Lead Managers:
Market Maker:
DRHP Link:
RHP Link:
Allotment Link:
Company Address:
[/IPOWEB IPO]`;

/** Kind and allowed options of a field (used by tests and admin guidance). */
export function quickPasteFieldInfo(field: QuickPasteField): { kind: Kind; options?: readonly string[] } {
  const spec: Spec = SPECS[field];
  return { kind: spec.kind, options: spec.options };
}
