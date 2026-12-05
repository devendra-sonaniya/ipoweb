import "server-only";
import { datedStatus, validDate } from "./ipoEngineValidation";
import { EngineError } from "./ipoEngineSecurity";

export const NSE_SUBSCRIPTION_URL = "https://www.nseindia.com/api/ipo-current-issue";
export type NSESubscription = { companyName: string; symbol: string; openDate: string; closeDate: string; total: number; offered: number; bids: number };
export function subscriptionWindow(now = new Date()) {
  const india = new Date(now.getTime() + 330 * 60_000);
  const minutes = india.getUTCHours() * 60 + india.getUTCMinutes();
  return india.getUTCDay() !== 0 && india.getUTCDay() !== 6 && minutes >= 570 && minutes <= 1050;
}
export function subscriptionEligible(ipo: Record<string, unknown>, now = new Date()) {
  // Explicit terminal states win; missing/unparseable dates never enable automation.
  return !["CLOSED", "LISTED", "UPCOMING"].includes(String(ipo.status)) && ipo.status === "OPEN" && datedStatus(ipo, now) === "OPEN";
}
function nseDate(value: unknown) {
  if (typeof value !== "string") return "";
  const match = value.match(/^(\d{2})-([A-Za-z]{3})-(\d{4})$/);
  if (!match) return "";
  const month = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(match[2].toLowerCase()) + 1;
  const result = `${match[3]}-${String(month).padStart(2, "0")}-${match[1]}`;
  return validDate(result) ? result : "";
}
export function parseNSESubscriptions(raw: unknown): NSESubscription[] {
  if (!Array.isArray(raw)) throw new EngineError("Exchange data temporarily unavailable.", 502);
  const records: NSESubscription[] = [];
  for (const row of raw) {
    if (!row || row.category !== "Total" || row.status !== "Active" || typeof row.companyName !== "string" || typeof row.symbol !== "string") continue;
    const openDate = nseDate(row.issueStartDate), closeDate = nseDate(row.issueEndDate);
    if (!openDate || !closeDate || closeDate < openDate) continue;
    if ([row.noOfTime, row.noOfSharesOffered, row.noOfsharesBid].some((v) => (typeof v !== "string" && typeof v !== "number") || String(v).trim() === "")) continue;
    const total = Number(row.noOfTime), offered = Number(row.noOfSharesOffered), bids = Number(row.noOfsharesBid);
    if (![total, offered, bids].every(Number.isFinite) || total < 0 || offered <= 0 || bids < 0 || Math.abs(bids / offered - total) > Math.max(0.01, total * 0.001)) continue;
    records.push({ companyName: row.companyName, symbol: row.symbol, openDate, closeDate, total, offered, bids });
  }
  if (raw.length && !records.length) throw new EngineError("Exchange data temporarily unavailable: no valid subscription rows.", 502);
  return records;
}
export async function fetchNSESubscriptions(fetcher = fetch) {
  try {
    const response = await fetcher(NSE_SUBSCRIPTION_URL, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20_000), headers: { Accept: "application/json" } });
    if (!response.ok || !response.headers.get("content-type")?.includes("json")) throw new Error();
    const text = await response.text();
    if (text.length > 2_000_000) throw new Error();
    return parseNSESubscriptions(JSON.parse(text));
  } catch { throw new EngineError("Exchange data temporarily unavailable.", 502); }
}
const identity = (s: unknown) => String(s ?? "").toLowerCase().replace(/\s+ipo\s*$/i, "").replace(/[^a-z0-9]/g, "");
export function matchNSESubscription(rows: NSESubscription[], ipo: Record<string, unknown>) {
  const matches = rows.filter((row) => identity(row.companyName) === identity(ipo.name) && (!ipo.openDate || row.openDate === ipo.openDate) && (!ipo.closeDate || row.closeDate === ipo.closeDate));
  return matches.length === 1 ? matches[0] : null;
}
export function subscriptionPatch(row: NSESubscription, now = new Date()) {
  return { fields: { subscription: `${row.total.toFixed(4).replace(/\.?0+$/, "")}x`, subscriptionSource: "NSE" }, metadata: { subscriptionUpdatedAt: now, subscriptionScope: "NSE_ONLY", subscriptionSourceUrl: NSE_SUBSCRIPTION_URL } };
}
