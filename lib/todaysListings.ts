/**
 * Selection for "Today's IPO Listings": IPOs whose listing date equals today's Asia/Kolkata
 * calendar date (any exchange). Pure functions (no DB, no writes) so they are testable.
 */

export type ListingCandidate = {
  name: string;
  slug?: string;
  type?: string;
  priceBand?: string;
  listingDate?: string;
  listingExchange?: string;
  listingPrice?: string;
  nseSymbol?: string;
  /** Equity ISIN when present on the record (optional; read only, not required by the schema). */
  isin?: string;
  updatedAt?: Date | string | null;
};

export type TodaysListing = {
  name: string;
  slug: string;
  /** IPO type as recorded (MAINBOARD, SME, NSE SME, BSE SME); used for the homepage type colour. */
  type?: string | null;
  nseSymbol: string | null;
  isin: string | null;
  issuePrice: number | null;
  /** Recorded listing-day price; null = "Listing Price Awaited". Never GMP, estimate or live price. */
  listingPrice: number | null;
  /** ((listingPrice − issuePrice) / issuePrice) × 100, only when both prices are recorded. */
  listingGain: number | null;
  /** listingPrice − issuePrice in ₹ per share, only when both prices are recorded. */
  listingGainAmount: number | null;
  /** Exchanges to look the stock up on, in order (from the recorded listing exchange). */
  exchanges: ("NSE" | "BSE")[];
};

const MONTHS: Record<string, number> = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
/** Year-less legacy dates ("24 Nov") are trusted only on recently updated records. */
const YEARLESS_TRUST_DAYS = 120;

export function istCalendarDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Returns YYYY-MM-DD, or "--MM-DD" for year-less dates, or null if unparseable. */
export function normalizeListingDate(value?: string): string | null {
  const input = value?.trim().toUpperCase();
  if (!input) return null;
  let m = input.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = input.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  m = input.match(/^(\d{1,2})[\s/-]+([A-Z]{3,9})[\s,/-]+(\d{4})$/);
  if (m && MONTHS[m[2].slice(0, 3)]) return `${m[3]}-${pad(MONTHS[m[2].slice(0, 3)])}-${pad(+m[1])}`;
  m = input.match(/^(\d{1,2})\s+([A-Z]{3,9})$/);
  if (m && MONTHS[m[2].slice(0, 3)]) return `--${pad(MONTHS[m[2].slice(0, 3)])}-${pad(+m[1])}`;
  return null;
}

/** NSE listings only: exchange mentions NSE, or a mainboard IPO with no exchange recorded. */
export function listsOnNSE(ipo: Pick<ListingCandidate, "listingExchange" | "type">) {
  const exchange = ipo.listingExchange?.trim().toUpperCase() ?? "";
  if (exchange) return exchange.includes("NSE");
  return (ipo.type ?? "").trim().toUpperCase() === "MAINBOARD";
}

/** Upper end of the price band is the final issue price. */
export function issuePriceFromBand(priceBand?: string): number | null {
  const numbers = priceBand?.replace(/,/g, "").match(/\d+(?:\.\d+)?/g)?.map(Number).filter((n) => n > 0);
  return numbers?.length ? Math.max(...numbers) : null;
}

/** Recorded listing price (last number in the field), or null when not recorded. */
export function recordedListingPrice(value?: string): number | null {
  const n = value?.replace(/,/g, "").match(/\d+(?:\.\d+)?/g)?.map(Number).at(-1);
  return n !== undefined && Number.isFinite(n) && n > 0 ? n : null;
}

export function listingGainPercent(issuePrice: number | null, listingPrice: number | null): number | null {
  return issuePrice && issuePrice > 0 && listingPrice !== null ? ((listingPrice - issuePrice) / issuePrice) * 100 : null;
}

/** "NSE, BSE" → [NSE, BSE]; "BSE SME" → [BSE]; nothing recorded → both, NSE first. */
export function listingExchanges(ipo: Pick<ListingCandidate, "listingExchange">): ("NSE" | "BSE")[] {
  const e = ipo.listingExchange?.toUpperCase() ?? "";
  const list = (["NSE", "BSE"] as const).filter((x) => e.includes(x) || (x === "NSE" && e.includes("EMERGE")));
  return list.length ? [...list] : ["NSE", "BSE"];
}

export function isListingToday(ipo: ListingCandidate, today: string, now = new Date()) {
  const date = normalizeListingDate(ipo.listingDate);
  if (!date) return false;
  if (!date.startsWith("--")) return date === today;
  if (date.slice(2) !== today.slice(5)) return false;
  const updated = ipo.updatedAt ? new Date(ipo.updatedAt) : null;
  return Boolean(updated && !Number.isNaN(updated.getTime()) && now.getTime() - updated.getTime() <= YEARLESS_TRUST_DAYS * 86_400_000);
}

export function selectTodaysListings(ipos: ListingCandidate[], today = istCalendarDate(), now = new Date()): TodaysListing[] {
  return ipos
    .filter((ipo) => ipo.name && ipo.slug && isListingToday(ipo, today, now))
    .map((ipo) => {
      const issuePrice = issuePriceFromBand(ipo.priceBand);
      const listingPrice = recordedListingPrice(ipo.listingPrice);
      return {
        name: ipo.name.trim(),
        slug: ipo.slug!,
        type: ipo.type?.trim() || null,
        nseSymbol: ipo.nseSymbol?.trim() || null,
        isin: ipo.isin?.trim().toUpperCase() || null,
        issuePrice,
        listingPrice,
        listingGain: listingGainPercent(issuePrice, listingPrice),
        listingGainAmount: issuePrice && issuePrice > 0 && listingPrice !== null ? listingPrice - issuePrice : null,
        exchanges: listingExchanges(ipo),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
