import { getIPOStatus } from "@/lib/allotmentButtonState";
import { deriveGMPMetrics } from "@/lib/homepageIPO";
import { normalizeListingDate } from "@/lib/todaysListings";
import { parseMultiple } from "@/lib/subscriptionView";

/** Fields used by "Today Closing IPOs" (read only; loaded by getClosingTodayIPOs). */
export type ClosingSource = {
  name: string;
  slug?: string;
  type?: string;
  status?: string;
  priceBand?: string;
  issueSize?: string;
  gmp?: string;
  gmpHistory?: Array<{ date: string; value: string }>;
  openDate?: string;
  closeDate?: string;
  listingDate?: string;
  subscription?: string;
  qibSubscription?: string;
  niiSubscription?: string;
  retailSubscription?: string;
  subscriptionUpdatedAt?: Date | string | null;
  subscriptionSource?: string;
  subscriptionScope?: string;
  dataSources?: { subscription?: { kind?: string; source?: string } };
};

export type SubscriptionScopeLabel = "NSE_ONLY" | "COMBINED" | "UNSPECIFIED";
export type ClosingRow = {
  name: string;
  slug: string;
  category: "MAINBOARD" | "SME" | "OTHER";
  priceBand: string | null;
  issueSize: string | null; // as recorded, e.g. "₹306.72 Cr"
  gmp: number | null; // ₹ per share from the GMP record (latest history entry)
  gmpPercent: number | null; // gmp / upper price band × 100
  total: number | null;
  qib: number | null;
  nii: number | null;
  retail: number | null;
  scope: SubscriptionScopeLabel;
  source: string | null;
  updatedAt: string | null; // ISO
  stale: boolean; // no subscription update today (IST)
  unavailable: boolean; // no subscription figure at all
};

const istDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const upperBand = (band?: string) => {
  const n = band?.replace(/,/g, "").match(/\d+(?:\.\d+)?/g)?.map(Number).filter((x) => x > 0);
  return n?.length ? Math.max(...n) : null;
};
const gmpNumber = (value: string) => {
  const m = value.replace(/,/g, "").match(/[-−+]?\s*\d+(?:\.\d+)?/);
  if (!m || /^\s*(?:--|n\/?a|na)\s*$/i.test(value)) return null;
  const n = Number(m[0].replace(/[−\s]/g, (c) => (c === "−" ? "-" : "")));
  return Number.isFinite(n) ? n : null;
};

/** "NSE_ONLY" from the NSE cron; "COMBINED" when recorded as all exchanges; otherwise not stated. */
export function scopeOf(scope?: string): SubscriptionScopeLabel {
  const s = (scope ?? "").trim().toUpperCase();
  if (s === "NSE_ONLY") return "NSE_ONLY";
  if (["COMBINED", "ALL", "ALL_EXCHANGES", "NSE_BSE", "NSE+BSE"].includes(s)) return "COMBINED";
  return "UNSPECIFIED";
}

/**
 * IPOs whose bidding closes today (IST): status OPEN by their dates and closeDate === today.
 * Mainboard and SME. Values come only from the record; missing figures stay null ("—").
 */
export function selectClosingToday(ipos: ClosingSource[], now: Date = new Date()): ClosingRow[] {
  const todayISO = istDate(now);
  const today = new Date(`${todayISO}T00:00:00`);
  return ipos
    .filter((ipo) => ipo.slug && normalizeListingDate(ipo.closeDate) === todayISO && getIPOStatus(ipo, today) === "OPEN")
    .map((ipo) => {
      const { currentGMP } = deriveGMPMetrics({ priceBand: ipo.priceBand ?? "", gmp: ipo.gmp ?? "", gmpHistory: ipo.gmpHistory ?? [] });
      const gmp = currentGMP ? gmpNumber(currentGMP) : null;
      const band = upperBand(ipo.priceBand);
      const updated = ipo.subscriptionUpdatedAt ? new Date(ipo.subscriptionUpdatedAt) : null;
      const updatedAt = updated && !Number.isNaN(updated.getTime()) ? updated : null;
      const values = { total: parseMultiple(ipo.subscription), qib: parseMultiple(ipo.qibSubscription), nii: parseMultiple(ipo.niiSubscription), retail: parseMultiple(ipo.retailSubscription) };
      const unavailable = Object.values(values).every((v) => v === null);
      const t = (ipo.type ?? "").toUpperCase();
      return {
        name: ipo.name.trim(),
        slug: ipo.slug!,
        category: t.includes("SME") ? "SME" : t.includes("MAINBOARD") ? "MAINBOARD" : "OTHER",
        priceBand: ipo.priceBand?.trim() || null,
        issueSize: ipo.issueSize?.trim() || null,
        gmp,
        gmpPercent: gmp !== null && band ? (gmp / band) * 100 : null,
        ...values,
        scope: scopeOf(ipo.subscriptionScope),
        source: ipo.subscriptionSource?.trim() || ipo.dataSources?.subscription?.source?.trim() || null,
        updatedAt: updatedAt ? updatedAt.toISOString() : null,
        stale: !unavailable && (!updatedAt || istDate(updatedAt) !== todayISO),
        unavailable,
      } satisfies ClosingRow;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
