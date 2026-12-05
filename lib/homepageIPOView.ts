import { getIPOStatus, type AllotmentButtonIPO } from "@/lib/allotmentButtonState";
import { deriveGMPMetrics } from "@/lib/homepageIPO";

export type HomepageIPO = AllotmentButtonIPO & {
  name: string;
  slug?: string;
  type: string;
  status: string;
  sentiment: string;
  priceBand: string;
  gmp: string;
  listingGain: string;
  subscription: string;
  openDate: string;
  closeDate: string;
  listingDate: string;
};

// Only fields needed by the homepage, including its apply/allotment actions.
export const homepageIPOProjection = {
  _id: 0, name: 1, slug: 1, type: 1, status: 1, sentiment: 1,
  priceBand: 1, gmp: 1, gmpHistory: 1, listingGain: 1, subscription: 1,
  openDate: 1, closeDate: 1, listingDate: 1, allotmentDate: 1,
  registrar: 1, growwIPOUrl: 1,
};

export function toHomepageIPO(record: Record<string, unknown>): HomepageIPO {
  const text = (key: string) => typeof record[key] === "string" ? record[key] : "";
  const metrics = deriveGMPMetrics(record);
  return {
    name: text("name"), slug: text("slug"), type: text("type"), status: text("status"),
    sentiment: text("sentiment"), priceBand: text("priceBand"),
    gmp: metrics.currentGMP, listingGain: metrics.estimatedGain || text("listingGain"),
    subscription: text("subscription"), openDate: text("openDate"), closeDate: text("closeDate"),
    listingDate: text("listingDate"), allotmentDate: text("allotmentDate"),
    registrar: text("registrar"), growwIPOUrl: text("growwIPOUrl"),
  };
}

/** Homepage table order: UPCOMING → OPEN → CLOSED (or CLOSE) → LISTED; anything else last. */
export const HOMEPAGE_STATUS_PRIORITY: Readonly<Record<string, number>> = { UPCOMING: 0, OPEN: 1, CLOSED: 2, CLOSE: 2, LISTED: 3 };
const UNKNOWN_STATUS_PRIORITY = 4;

/** Case-insensitive priority of a status value ("upcoming", " Closed ", "CLOSE" …). */
export function statusPriority(status?: string | null) {
  const key = (status ?? "").trim().toUpperCase();
  return HOMEPAGE_STATUS_PRIORITY[key] ?? UNKNOWN_STATUS_PRIORITY;
}

/**
 * Display order for the homepage IPO table. The status is the one shown in the table (derived from
 * the IPO dates, as elsewhere on the site). Display order only: records are not modified.
 */
export function orderHomepageIPOs(ipos: HomepageIPO[], calendarDate: string) {
  const today = new Date(`${calendarDate}T00:00:00`);
  // Stable sort retains the existing newest-first order within each status.
  return ipos.map((ipo) => ({ ipo, rank: statusPriority(getIPOStatus(ipo, today)) }))
    .sort((a, b) => a.rank - b.rank).map(({ ipo }) => ipo);
}
