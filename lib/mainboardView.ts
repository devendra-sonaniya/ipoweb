import { getIPOStatus, parseIPODate, type IPOStatus } from "@/lib/allotmentButtonState";
import { formatIPODate } from "@/lib/formatIPODate";
import { calculateListingGain, parseIPOAmount } from "@/lib/listingPerformance";
import { parseMultiple } from "@/lib/subscriptionView";
import { deriveGMPMetrics } from "@/lib/homepageIPO";

/** Fields the Mainboard page uses (client/test safe; loaded by getMainboardPageIPOs). */
export type MainboardSource = {
  name: string;
  slug: string;
  type?: string;
  status?: string;
  priceBand?: string;
  lotSize?: string;
  minimumInvestment?: string;
  issueSize?: string;
  openDate?: string;
  closeDate?: string;
  listingDate?: string;
  listingPrice?: string;
  subscription?: string;
  subscriptionScope?: string;
  gmp?: string;
  gmpHistory?: Array<{ date: string; value: string }>;
};

export type MainboardRow = {
  name: string;
  slug: string;
  category: "MAINBOARD" | "SME" | "OTHER";
  typeLabel: string;
  status: IPOStatus;
  closesToday: boolean;
  issueSize: string | null; // source text
  issueSizeCr: number | null; // ₹ crore, only when the text states a ₹… Cr amount
  priceBand: string | null;
  lotSize: string | null;
  minimumInvestment: string | null; // source text, never calculated
  subscription: number | null;
  nseOnly: boolean;
  openDate: string;
  closeDate: string;
  listingDate: string;
  openISO: string | null;
  closeISO: string | null; // null when the close date is missing or has no year
  gmp: number | null; // ₹ per share, latest GMP record (unofficial grey-market data)
  gmpPercent: number | null; // gmp / upper price band × 100
  listingPrice: number | null;
  gain: number | null; // actual listing gain: listed IPOs with a recorded listing price only
  year: number | null; // IPO year from the open date (null when stored without a year)
};

const MISSING = /^(?:|-+|—|n\/?a|na|tba|nil)$/i;
const clean = (v?: string) => (v && !MISSING.test(v.trim()) ? v.trim() : null);
const dated = (value?: string) => (/\b\d{4}\b/.test(value ?? "") ? parseIPODate(value) : null);
const iso = (d: Date | null) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : null);

/** "₹1,200 Cr", "aggregating up to ₹51.46 Cr", "₹1,200.50 crore" → crore. Share counts or lakh amounts → null. */
export function issueSizeInCrore(text?: string | null): number | null {
  const m = (text ?? "").replace(/,/g, "").match(/(?:₹|rs\.?|inr)\s*(\d+(?:\.\d+)?)\s*(?:cr\b|crores?\b)/i);
  const n = m ? Number(m[1]) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}

export const isMainboard = (type?: string) => (type ?? "").trim().toUpperCase() === "MAINBOARD";
/** SME, NSE SME and BSE SME (the IPO admin form's SME types). */
export const isSME = (type?: string) => /\bSME\b/i.test(type ?? "");

export function buildMainboardRows(ipos: MainboardSource[], today: Date, matches: (type?: string) => boolean = isMainboard): MainboardRow[] {
  const todayISO = iso(today);
  return ipos
    .filter((ipo) => ipo.slug && matches(ipo.type))
    .map((ipo) => {
      const status = getIPOStatus(ipo, today);
      const open = dated(ipo.openDate);
      const close = dated(ipo.closeDate);
      const overall = parseMultiple(ipo.subscription);
      const gain = status === "LISTED" ? calculateListingGain(ipo.priceBand ?? "", ipo.listingPrice) : null;
      const listingPrice = parseIPOAmount(ipo.listingPrice);
      const t = (ipo.type ?? "").trim().toUpperCase();
      const { currentGMP } = deriveGMPMetrics({ priceBand: ipo.priceBand ?? "", gmp: ipo.gmp ?? "", gmpHistory: ipo.gmpHistory ?? [] });
      const gmpMatch = currentGMP && !/^\s*(?:--|n\/?a|na)\s*$/i.test(currentGMP) ? currentGMP.replace(/,/g, "").replace(/−/g, "-").match(/-?\d+(?:\.\d+)?/) : null;
      const gmp = gmpMatch ? Number(gmpMatch[0]) : null;
      const upper = ipo.priceBand?.replace(/,/g, "").match(/\d+(?:\.\d+)?/g)?.map(Number).filter((n) => n > 0);
      const band = upper?.length ? Math.max(...upper) : null;
      return {
        name: ipo.name,
        slug: ipo.slug,
        category: (t.includes("SME") ? "SME" : t === "MAINBOARD" ? "MAINBOARD" : "OTHER") as MainboardRow["category"],
        typeLabel: ipo.type?.trim() || "--",
        status,
        closesToday: status === "OPEN" && iso(close) === todayISO,
        issueSize: clean(ipo.issueSize),
        issueSizeCr: issueSizeInCrore(ipo.issueSize),
        priceBand: clean(ipo.priceBand),
        lotSize: clean(ipo.lotSize),
        minimumInvestment: clean(ipo.minimumInvestment),
        subscription: overall === 0 && status !== "OPEN" ? null : overall, // stored 0 after close = not reported
        nseOnly: ipo.subscriptionScope === "NSE_ONLY",
        openDate: formatIPODate(ipo.openDate, "--"),
        closeDate: formatIPODate(ipo.closeDate, "--"),
        listingDate: formatIPODate(ipo.listingDate, "--"),
        openISO: iso(open),
        closeISO: iso(close),
        gmp: gmp !== null && Number.isFinite(gmp) ? gmp : null,
        gmpPercent: gmp !== null && Number.isFinite(gmp) && band ? (gmp / band) * 100 : null,
        listingPrice: status === "LISTED" && listingPrice !== null && listingPrice > 0 ? listingPrice : null,
        gain: gain !== null && Number.isFinite(gain) ? gain : null,
        year: open ? open.getFullYear() : null,
      };
    });
}

const RANK: Record<IPOStatus, number> = { OPEN: 0, UPCOMING: 1, CLOSED: 2, LISTED: 3 };
export type MainboardSort = "STATUS" | "NEWEST" | "OLDEST" | "SUBSCRIPTION" | "GAIN";

export function sortMainboard(rows: MainboardRow[], sort: MainboardSort) {
  const byDate = (a: MainboardRow, b: MainboardRow) => (b.openISO ?? "").localeCompare(a.openISO ?? "");
  const nullsLast = (a: number | null, b: number | null) => (a === null ? (b === null ? 0 : 1) : b === null ? -1 : b - a);
  const list = [...rows];
  switch (sort) {
    case "NEWEST": return list.sort(byDate);
    case "OLDEST": return list.sort((a, b) => (a.openISO ?? "9").localeCompare(b.openISO ?? "9"));
    case "SUBSCRIPTION": return list.sort((a, b) => nullsLast(a.subscription, b.subscription) || byDate(a, b));
    case "GAIN": return list.sort((a, b) => nullsLast(a.gain, b.gain) || byDate(a, b));
    default: return list.sort((a, b) => RANK[a.status] - RANK[b.status] || byDate(a, b));
  }
}

export type MainboardStatusFilter = "ALL" | IPOStatus | "CLOSE_TODAY";
export type MainboardFilters = { status: MainboardStatusFilter; year: "ALL" | number; query: string; type?: "ALL" | "MAINBOARD" | "SME" };

export function filterMainboard(rows: MainboardRow[], f: MainboardFilters) {
  const q = f.query.trim().toLowerCase();
  return rows.filter((r) =>
    (f.status === "ALL" || (f.status === "CLOSE_TODAY" ? r.closesToday : r.status === f.status)) &&
    (!f.type || f.type === "ALL" || r.category === f.type) &&
    (f.year === "ALL" || r.year === f.year) &&
    (!q || r.name.toLowerCase().includes(q)));
}

export function statusCounts(rows: MainboardRow[]) {
  const count = (s: IPOStatus) => rows.filter((r) => r.status === s).length;
  return { ALL: rows.length, OPEN: count("OPEN"), CLOSE_TODAY: rows.filter((r) => r.closesToday).length, UPCOMING: count("UPCOMING"), LISTED: count("LISTED"), CLOSED: count("CLOSED") };
}

/** Insights from real rows only. Averages state how many IPOs they are based on. */
export function mainboardInsights(rows: MainboardRow[]) {
  const sizes = rows.map((r) => r.issueSizeCr).filter((n): n is number => n !== null);
  const finalSubs = rows.filter((r) => r.status === "CLOSED" || r.status === "LISTED").map((r) => r.subscription).filter((n): n is number => n !== null);
  const gains = rows.filter((r) => r.gain !== null);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
  const best = gains.reduce<MainboardRow | null>((b, r) => (b === null || r.gain! > b.gain! ? r : b), null);
  const worst = gains.reduce<MainboardRow | null>((w, r) => (w === null || r.gain! < w.gain! ? r : w), null);
  return {
    total: rows.length,
    issueSizeCr: sizes.length ? sizes.reduce((s, x) => s + x, 0) : null,
    issueSizeCount: sizes.length,
    averageSubscription: avg(finalSubs),
    subscriptionCount: finalSubs.length,
    averageGain: avg(gains.map((r) => r.gain!)),
    gainCount: gains.length,
    best,
    worst: worst && best && worst.slug !== best.slug ? worst : null,
  };
}

export function mainboardArchive(rows: MainboardRow[]) {
  const counts = new Map<number, number>();
  let undated = 0;
  for (const r of rows) {
    if (r.year === null) undated += 1;
    else counts.set(r.year, (counts.get(r.year) ?? 0) + 1);
  }
  return { years: [...counts.entries()].sort((a, b) => b[0] - a[0]).map(([year, count]) => ({ year, count })), undated };
}
