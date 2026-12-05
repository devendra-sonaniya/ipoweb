import { getIPOStatus, parseIPODate } from "@/lib/allotmentButtonState";
import { parseIPOAmount } from "@/lib/listingPerformance";

/**
 * Read-only data-quality checks for IPO listing data (admin review only). Nothing here edits,
 * fills or deletes records: each issue is reported for an admin to verify against official sources.
 */
export type HealthSource = {
  name: string;
  slug?: string;
  type?: string;
  status?: string;
  priceBand?: string;
  openDate?: string;
  closeDate?: string;
  listingDate?: string;
  listingPrice?: string;
  updatedAt?: Date | string;
};

export type HealthItem = {
  name: string;
  slug: string | null;
  type: string;
  storedStatus: string;
  dateStatus: string; // status derived from the IPO dates (what the public pages use)
  listingDate: string; // as stored
  issuePrice: number | null;
  listingPrice: string; // as stored
  updatedAt: string | null;
};

export type HealthReport = {
  missingListingPrice: HealthItem[];
  priceEqualsIssue: HealthItem[];
  incompleteListingDate: HealthItem[];
  listingDateWithoutYear: HealthItem[];
  staleStatus: HealthItem[];
};

const hasNumber = (v?: string) => /\d/.test(v ?? "");
const hasYear = (v?: string) => /\b\d{4}\b/.test(v ?? "");

export function buildHealthReport(ipos: HealthSource[], today: Date): HealthReport {
  const report: HealthReport = { missingListingPrice: [], priceEqualsIssue: [], incompleteListingDate: [], listingDateWithoutYear: [], staleStatus: [] };
  for (const ipo of ipos) {
    const listingDate = ipo.listingDate?.trim() ?? "";
    const parsed = parseIPODate(listingDate);
    const datedWithYear = parsed && hasYear(listingDate) ? parsed : null;
    const dateStatus = getIPOStatus(ipo, today);
    const issuePrice = parseIPOAmount(ipo.priceBand);
    const listingPrice = parseIPOAmount(ipo.listingPrice);
    const item: HealthItem = {
      name: ipo.name,
      slug: ipo.slug || null,
      type: ipo.type?.trim() || "--",
      storedStatus: ipo.status?.trim() || "--",
      dateStatus,
      listingDate: listingDate || "(empty)",
      issuePrice: issuePrice && issuePrice > 0 ? issuePrice : null,
      listingPrice: ipo.listingPrice?.trim() || "(empty)",
      updatedAt: ipo.updatedAt ? new Date(ipo.updatedAt).toISOString() : null,
    };

    // Listing date (with a year) has passed, but no listing price is recorded.
    if (datedWithYear && datedWithYear <= today && !hasNumber(ipo.listingPrice)) report.missingListingPrice.push(item);
    // Listing price exactly equals the issue price (upper band): possibly a placeholder.
    if (issuePrice && issuePrice > 0 && listingPrice !== null && listingPrice === issuePrice) report.priceEqualsIssue.push(item);
    // Listing date empty or not a recognisable date although bidding has closed.
    if (!parsed && (dateStatus === "CLOSED" || dateStatus === "LISTED" || ipo.status?.trim().toUpperCase() === "LISTED" || hasNumber(ipo.listingPrice))) report.incompleteListingDate.push(item);
    // A date such as "05 Oct" without a year (public pages cannot place it in a year).
    if (parsed && !hasYear(listingDate)) report.listingDateWithoutYear.push(item);
    // Stored status disagrees with the status implied by the dates (dated records only).
    if (datedWithYear && ipo.status && ipo.status.trim().toUpperCase() !== dateStatus) report.staleStatus.push(item);
  }
  const byDate = (a: HealthItem, b: HealthItem) => b.listingDate.localeCompare(a.listingDate) || a.name.localeCompare(b.name);
  for (const list of Object.values(report)) list.sort(byDate);
  return report;
}
