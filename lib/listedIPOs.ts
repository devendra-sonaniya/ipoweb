import { getIPOStatus, parseIPODate } from "@/lib/allotmentButtonState";
import { calculateListingGain, parseIPOAmount } from "@/lib/listingPerformance";

/** Fields the Listed IPO page needs (subset of PublicIPO, so this module stays client/test safe). */
export type ListedIPOSource = {
  name: string;
  slug: string;
  type?: string;
  status?: string;
  priceBand?: string;
  openDate?: string;
  closeDate?: string;
  listingDate?: string;
  listingPrice?: string;
  issueSize?: string;
};

export type ListedIPOCategory = "MAINBOARD" | "SME" | "OTHER";

/** One table row. Every value comes from the IPO record; null means "not in the database". */
export type ListedIPORow = {
  name: string;
  slug: string;
  category: ListedIPOCategory;
  typeLabel: string;
  issuePrice: number | null; // upper end of the price band
  listingPrice: number | null;
  gain: number | null; // % from issue price to listing price
  issueSize: string | null; // source text, e.g. "₹51.46 Cr"
  listingDate: string | null; // YYYY-MM-DD when the source date has a year
  listingDateText: string; // source date as stored (shown when the year is missing)
  year: number | null; // null when the stored date has no year
  scheduled: boolean; // listing date is after today (no listing yet)
  /** Listed, but no listing price recorded yet: never counted as a gainer or loser. */
  awaitingPrice: boolean;
  /** Recorded listing price is exactly the issue price: possibly a placeholder, flagged for admin review. */
  priceEqualsIssue: boolean;
};

export function ipoCategory(type?: string): ListedIPOCategory {
  const t = (type ?? "").trim().toUpperCase();
  if (t.includes("SME")) return "SME";
  if (t.includes("MAINBOARD")) return "MAINBOARD";
  return "OTHER";
}

const hasYear = (value?: string) => /\b\d{4}\b/.test(value ?? "");
const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Listed IPOs = the existing page's rule: status LISTED or a parseable listing date
 * (which also covers listings scheduled in the next few days). Sorted by listing date, newest first.
 */
export function buildListedRows(ipos: ListedIPOSource[], todayISO: string): ListedIPORow[] {
  const today = new Date(`${todayISO}T00:00:00`);
  return ipos
    .filter((ipo) => ipo.slug && (getIPOStatus(ipo, today) === "LISTED" || Boolean(parseIPODate(ipo.listingDate))))
    .map((ipo) => {
      const parsed = parseIPODate(ipo.listingDate);
      const dated = parsed && hasYear(ipo.listingDate) ? parsed : null;
      const issuePrice = parseIPOAmount(ipo.priceBand);
      const listingPrice = parseIPOAmount(ipo.listingPrice);
      const gain = calculateListingGain(ipo.priceBand ?? "", ipo.listingPrice);
      const category = ipoCategory(ipo.type);
      const scheduled = Boolean(dated && dated > today);
      const verifiedIssue = issuePrice && issuePrice > 0 ? issuePrice : null;
      const verifiedListing = listingPrice !== null && listingPrice > 0 ? listingPrice : null;
      return {
        name: ipo.name,
        slug: ipo.slug,
        category,
        typeLabel: ipo.type?.trim() || (category === "OTHER" ? "--" : category),
        issuePrice: verifiedIssue,
        listingPrice: verifiedListing,
        // Only from recorded issue and listing prices; the stored listingGain (GMP-derived) is never used.
        gain: verifiedListing !== null && verifiedIssue !== null && gain !== null && Number.isFinite(gain) ? gain : null,
        issueSize: ipo.issueSize?.trim() || null,
        listingDate: dated ? isoDate(dated) : null,
        listingDateText: ipo.listingDate?.trim() || "",
        year: dated ? dated.getFullYear() : null,
        scheduled,
        awaitingPrice: !scheduled && verifiedListing === null,
        priceEqualsIssue: verifiedListing !== null && verifiedIssue !== null && verifiedListing === verifiedIssue,
      };
    })
    .sort((a, b) => (b.listingDate ?? "").localeCompare(a.listingDate ?? ""));
}

export type ListedSummary = {
  listed: number; // listing date reached (scheduled ones excluded)
  withGain: number; // IPOs that have both issue and listing price
  awaitingPrice: number; // listed without a recorded listing price (excluded from gain statistics)
  averageGain: number | null;
  gainers: number;
  losers: number;
  mainboard: number;
  sme: number;
};

export function summarizeListed(rows: ListedIPORow[]): ListedSummary {
  const listed = rows.filter((r) => !r.scheduled);
  const gains = listed.map((r) => r.gain).filter((g): g is number => g !== null);
  return {
    listed: listed.length,
    withGain: gains.length,
    awaitingPrice: listed.filter((r) => r.awaitingPrice).length,
    averageGain: gains.length ? gains.reduce((sum, g) => sum + g, 0) / gains.length : null,
    gainers: gains.filter((g) => g > 0).length,
    losers: gains.filter((g) => g < 0).length,
    mainboard: listed.filter((r) => r.category === "MAINBOARD").length,
    sme: listed.filter((r) => r.category === "SME").length,
  };
}

/** Year-wise archive from real records, newest year first; undated rows counted separately. */
export function yearArchive(rows: ListedIPORow[]) {
  const counts = new Map<number, number>();
  let undated = 0;
  for (const r of rows) {
    if (r.scheduled) continue;
    if (r.year === null) undated += 1;
    else counts.set(r.year, (counts.get(r.year) ?? 0) + 1);
  }
  return { years: [...counts.entries()].sort((a, b) => b[0] - a[0]).map(([year, count]) => ({ year, count })), undated };
}

export type ListedFilters = { type: "ALL" | "MAINBOARD" | "SME"; year: "ALL" | "TODAY" | number; query: string };

export function filterListed(rows: ListedIPORow[], filters: ListedFilters, todayISO: string) {
  const q = filters.query.trim().toLowerCase();
  return rows.filter((r) => {
    if (filters.type !== "ALL" && r.category !== filters.type) return false;
    if (filters.year === "TODAY" && r.listingDate !== todayISO) return false;
    if (typeof filters.year === "number" && r.year !== filters.year) return false;
    if (q && !r.name.toLowerCase().includes(q)) return false;
    return true;
  });
}
