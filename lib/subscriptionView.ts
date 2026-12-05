import { getIPOStatus, parseIPODate, type IPOStatus } from "@/lib/allotmentButtonState";
import { formatIPODate } from "@/lib/formatIPODate";

/** IPO fields the subscription page uses (client/test safe; loaded by getSubscriptionPageIPOs). */
export type SubscriptionSource = {
  name: string;
  slug: string;
  type?: string;
  status?: string;
  priceBand?: string;
  openDate?: string;
  closeDate?: string;
  listingDate?: string;
  lotSize?: string;
  minimumInvestment?: string;
  subscription?: string;
  qibSubscription?: string;
  niiSubscription?: string;
  retailSubscription?: string;
  employeeSubscription?: string;
  shareholderSubscription?: string;
  subscriptionScope?: string;
  subscriptionSource?: string;
  subscriptionUpdatedAt?: Date | string;
  lastUpdated?: string;
};

export type SubscriptionCategory = "MAINBOARD" | "SME" | "OTHER";
export type SubscriptionRow = {
  name: string;
  slug: string;
  category: SubscriptionCategory;
  typeLabel: string;
  status: IPOStatus;
  overall: number | null;
  retail: number | null;
  nii: number | null;
  qib: number | null;
  employee: number | null;
  shareholder: number | null;
  openDate: string; // display text ("--" when not recorded)
  closeDate: string;
  closeISO: string | null;
  openISO: string | null;
  priceBand: string | null;
  lotSize: string | null;
  minimumInvestment: string | null;
  nseOnly: boolean; // overall figure covers NSE bids only
  source: string | null; // e.g. "NSE"
  updatedAt: string | null; // ISO timestamp of the NSE subscription sync
  updatedLabel: string | null; // IST date/time, or the admin "last updated" date
};

const NOT_REPORTED = /^(?:|-+|—|n\/?a|na|tba|nil|not yet open|not started|awaited|yet to open)$/i;

/**
 * "45.20x", "45.2 times", "45.2" → 45.2. Anything that is not a plain multiple (e.g. "Not Yet Open")
 * is null = not reported. Values are never estimated or rounded beyond display formatting.
 */
export function parseMultiple(value?: string | null): number | null {
  const v = (value ?? "").trim();
  if (NOT_REPORTED.test(v)) return null;
  const m = v.replace(/,/g, "").match(/^(\d+(?:\.\d+)?)\s*(?:x|times)?\s*(?:\([^)]*\))?$/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

export const formatMultiple = (n: number | null) => (n === null ? null : `${n.toFixed(2)}x`);

const clean = (v?: string) => {
  const t = v?.trim();
  return t && !NOT_REPORTED.test(t) ? t : null;
};
const isoOf = (value?: string) => {
  const d = /\b\d{4}\b/.test(value ?? "") ? parseIPODate(value) : null; // a date without a year is not dated
  return d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` : null;
};
const istDateTime = (d: Date) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(d);

export function categoryOf(type?: string): SubscriptionCategory {
  const t = (type ?? "").toUpperCase();
  return t.includes("SME") ? "SME" : t.includes("MAINBOARD") ? "MAINBOARD" : "OTHER";
}

/**
 * Rows: every OPEN and UPCOMING IPO, plus CLOSED/LISTED IPOs that have subscription data
 * (the previous page showed only IPOs with data). Order: open (closing soonest), upcoming
 * (opening soonest), then closed/listed (most recently closed).
 */
export function buildSubscriptionRows(ipos: SubscriptionSource[], today: Date): SubscriptionRow[] {
  const rank: Record<IPOStatus, number> = { OPEN: 0, UPCOMING: 1, CLOSED: 2, LISTED: 3 };
  return ipos
    .filter((ipo) => ipo.slug)
    .map((ipo): SubscriptionRow => {
      const status = getIPOStatus(ipo, today);
      const updated = ipo.subscriptionUpdatedAt ? new Date(ipo.subscriptionUpdatedAt) : null;
      const validUpdated = updated && !Number.isNaN(updated.getTime()) ? updated : null;
      const category = categoryOf(ipo.type);
      // A stored 0 after bidding closed means "no figure / category not offered", not real zero demand.
      const m = (v?: string) => { const n = parseMultiple(v); return n === 0 && status !== "OPEN" ? null : n; };
      return {
        name: ipo.name,
        slug: ipo.slug,
        category,
        typeLabel: ipo.type?.trim() || "--",
        status,
        overall: m(ipo.subscription),
        retail: m(ipo.retailSubscription),
        nii: m(ipo.niiSubscription),
        qib: m(ipo.qibSubscription),
        employee: m(ipo.employeeSubscription),
        shareholder: m(ipo.shareholderSubscription),
        openDate: formatIPODate(ipo.openDate, "--"),
        closeDate: formatIPODate(ipo.closeDate, "--"),
        openISO: isoOf(ipo.openDate),
        closeISO: isoOf(ipo.closeDate),
        priceBand: clean(ipo.priceBand),
        lotSize: clean(ipo.lotSize),
        minimumInvestment: clean(ipo.minimumInvestment),
        nseOnly: ipo.subscriptionScope === "NSE_ONLY",
        source: clean(ipo.subscriptionSource),
        updatedAt: validUpdated ? validUpdated.toISOString() : null,
        updatedLabel: validUpdated ? `${istDateTime(validUpdated)} IST` : clean(ipo.lastUpdated) ? formatIPODate(ipo.lastUpdated, "--") : null,
      };
    })
    .filter((r) => r.status === "OPEN" || r.status === "UPCOMING" || [r.overall, r.retail, r.nii, r.qib, r.employee, r.shareholder].some((v) => v !== null))
    .sort((a, b) => rank[a.status] - rank[b.status]
      || (a.status === "OPEN" ? (a.closeISO ?? "9").localeCompare(b.closeISO ?? "9")
        : a.status === "UPCOMING" ? (a.openISO ?? "9").localeCompare(b.openISO ?? "9")
          : (b.closeISO ?? "").localeCompare(a.closeISO ?? "")));
}

export const RECENT_DAYS = 14;

/** Summary from real rows: open now, and highest overall / retail among open + recently closed IPOs. */
export function summarizeSubscriptions(rows: SubscriptionRow[], todayISO: string) {
  const since = new Date(`${todayISO}T00:00:00Z`);
  since.setUTCDate(since.getUTCDate() - RECENT_DAYS);
  const sinceISO = since.toISOString().slice(0, 10);
  const recentlyClosed = rows.filter((r) => (r.status === "CLOSED" || r.status === "LISTED") && r.closeISO !== null && r.closeISO >= sinceISO && r.closeISO <= todayISO);
  const pool = [...rows.filter((r) => r.status === "OPEN"), ...recentlyClosed];
  const top = (key: "overall" | "retail") => pool.reduce<SubscriptionRow | null>((best, r) => (r[key] !== null && (best === null || r[key]! > best[key]!) ? r : best), null);
  return { open: rows.filter((r) => r.status === "OPEN").length, recentlyClosed: recentlyClosed.length, topOverall: top("overall"), topRetail: top("retail") };
}

export type SubscriptionFilters = { type: "ALL" | "MAINBOARD" | "SME"; status: "ALL" | "OPEN" | "CLOSED" | "UPCOMING"; query: string };

export function filterSubscriptions(rows: SubscriptionRow[], f: SubscriptionFilters) {
  const q = f.query.trim().toLowerCase();
  return rows.filter((r) =>
    (f.type === "ALL" || r.category === f.type) &&
    (f.status === "ALL" || (f.status === "CLOSED" ? r.status === "CLOSED" || r.status === "LISTED" : r.status === f.status)) &&
    (!q || r.name.toLowerCase().includes(q)));
}
