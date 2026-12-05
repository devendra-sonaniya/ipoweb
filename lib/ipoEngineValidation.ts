import { IPO_IMPORT_FIELD_NAMES, IPO_IMPORT_FIELD_SET } from "./ipoImportFields";

export type EngineFields = Record<string, string>;
export type FieldEvidence = { kind: "FACT" | "AI_ANALYSIS" | "ADMIN_EDIT"; source: string; quote: string; originalValue?: string };
export const ENGINE_FIELDS = IPO_IMPORT_FIELD_NAMES.filter((field) => field !== "gmpHistory");
export const ANALYSIS_FIELDS = new Set(["companyOverview", "businessModel", "strengths", "risks", "businessRisk", "debtRisk", "valuation", "financials", "objectsOfIssue"]);
export const GMP_FIELDS = new Set(["gmp", "gmpTrend", "gmpSource", "listingGain", "gmpHistory"]);
export function ipoNamePattern(name: string) {
  const base = name.trim().replace(/\s+IPO$/i, "");
  return `^${base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\s+IPO)?$`;
}
export function validDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
export function istDate(now = new Date()) { return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10); }
export function datedStatus(fields: Record<string, unknown>, now = new Date()): string | null {
  const today = istDate(now);
  const open = String(fields.openDate ?? ""), close = String(fields.closeDate ?? ""), listing = String(fields.listingDate ?? "");
  if (validDate(listing) && listing <= today) return "LISTED";
  if (!validDate(open) || !validDate(close) || close < open) return null;
  return today < open ? "UPCOMING" : today > close ? "CLOSED" : "OPEN";
}
export function validateEngineFields(input: unknown, required = true) {
  const fields: EngineFields = {}, errors: string[] = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) return { fields, errors: ["IPO fields must be an object."] };
  for (const [key, value] of Object.entries(input)) {
    if (!IPO_IMPORT_FIELD_SET.has(key) || key === "gmpHistory") { errors.push(`Unsupported field: ${key}`); continue; }
    if (value !== null && typeof value !== "string") { errors.push(`${key} must be text or null.`); continue; }
    fields[key] = (value ?? "").trim();
    if (fields[key].length > 20_000) errors.push(`${key} is too long.`);
  }
  if (required) for (const field of ["name", "type", "listingExchange"]) if (!fields[field]) errors.push(`${field} is required.`);
  const enums: Record<string, string[]> = { type: ["MAINBOARD", "SME", "NSE SME", "BSE SME"], status: ["OPEN", "UPCOMING", "CLOSED", "LISTED"], subscriptionSource: ["NSE", "BSE"], debtRisk: ["LOW", "MEDIUM", "HIGH"], businessRisk: ["LOW", "MEDIUM", "HIGH"], valuation: ["ATTRACTIVE", "FAIR", "EXPENSIVE"] };
  for (const [key, allowed] of Object.entries(enums)) if (fields[key] && !allowed.includes(fields[key])) errors.push(`Invalid ${key}.`);
  if (fields.listingExchange && !/^(?:NSE|BSE|NSE SME|BSE SME|NSE EMERGE|BSE SME, NSE|NSE, BSE|BSE, NSE|NSE & BSE)$/i.test(fields.listingExchange)) errors.push("Invalid listingExchange. Use NSE, BSE, NSE SME, BSE SME or NSE, BSE.");
  const dates = ["openDate", "closeDate", "allotmentDate", "refundDate", "dematCreditDate", "listingDate"];
  for (const key of dates) if (fields[key] && !validDate(fields[key])) errors.push(`${key} must be a valid YYYY-MM-DD date.`);
  const ordered = dates.filter((key) => validDate(fields[key] || ""));
  for (let i = 1; i < ordered.length; i++) if (fields[ordered[i]] < fields[ordered[i - 1]]) errors.push(`${ordered[i]} is earlier than ${ordered[i - 1]}.`);
  for (const [key, value] of Object.entries(fields)) {
    if (!value) continue;
    if (/^(subscription|qibSubscription|niiSubscription|retailSubscription|employeeSubscription|shareholderSubscription)$/.test(key) && !/^\d+(?:\.\d+)?x?$/i.test(value)) errors.push(`${key} must be a non-negative subscription multiple.`);
    if (/^(lotSize|retailMinLot|retailMaxLot|retailMinShares|retailMaxShares|sHniLot|sHniShares|bHniLot|bHniShares)$/.test(key) && (!/^\d[\d,]*$/.test(value) || Number(value.replaceAll(",", "")) < 1)) errors.push(`${key} must be a positive whole number.`);
    if (/^(issueSize|freshIssue|offerForSale|minimumInvestment|faceValue|retailMinAmount|retailMaxAmount|sHniAmount|bHniAmount)$/.test(key) && !/^(?:₹|Rs\.?|INR)?\s*\d[\d,]*(?:\.\d+)?\s*(?:crores?|cr\.?|lakhs?|lacs?|million|billion)?$/i.test(value)) errors.push(`Invalid numeric amount for ${key}.`);
    if (/^(?:revenueFY|profitFY|totalAssetsFY|peer\d*(?:Revenue|PAT|EPS|PE|MarketCap|ROE|RONW|DebtEquity|TotalAssets))/.test(key) && !/^(?:₹|Rs\.?|INR)?\s*-?\d[\d,]*(?:\.\d+)?\s*(?:%|x|crores?|cr\.?|lakhs?|lacs?|million|billion)?$/i.test(value)) errors.push(`Invalid numeric value for ${key}.`);
    if (/^(?:revenueGrowth|patGrowth|eps|dilutedEPS|peRatio|industryPE|pbRatio|roe|roce|ronw|patMargin|ebitdaMargin|debtToEquity|bookValue|listingPrice|listingGain|marketCapPostIPO|ipoValuation|employeeDiscount|retailDiscount)$/.test(key) && !/^(?:₹|Rs\.?|INR)?\s*-?\d[\d,]*(?:\.\d+)?\s*(?:%|x|crores?|cr\.?|lakhs?|lacs?|million|billion)?$/i.test(value)) errors.push(`Invalid numeric value for ${key}.`);
    if (/(?:Reservation|PromoterHolding)$/.test(key) && (!/^\d+(?:\.\d+)?%?$/.test(value) || Number(value.replace("%", "")) > 100)) errors.push(`${key} must be a percentage between 0 and 100.`);
    if (key === "gmp" && !/^(?:₹|Rs\.?|INR)?\s*-?\d[\d,]*(?:\.\d+)?$/i.test(value)) errors.push("Invalid GMP value.");
    if (/(?:Link|Url)$/.test(key)) { try { const url = new URL(value); if (url.protocol !== "https:" || url.username || url.password) throw new Error(); } catch { errors.push(`${key} must be an HTTPS URL.`); } }
  }
  for (const [minimum, maximum] of [["retailMinLot", "retailMaxLot"], ["retailMinShares", "retailMaxShares"]]) {
    if (fields[minimum] && fields[maximum] && Number(fields[minimum].replaceAll(",", "")) > Number(fields[maximum].replaceAll(",", ""))) errors.push(`${minimum} exceeds ${maximum}.`);
  }
  if (fields.priceBand) {
    const clean = fields.priceBand.replace(/₹|Rs\.?|INR|,/gi, "").trim();
    const match = clean.match(/^(\d+(?:\.\d+)?)(?:\s*(?:-|–|—|to)\s*(\d+(?:\.\d+)?))?$/i);
    if (!match || Number(match[1]) <= 0 || (match[2] && Number(match[2]) < Number(match[1]))) errors.push("Invalid price band.");
  }
  return { fields, errors };
}

export function reviewedEvidence(fields: EngineFields, original: EngineFields, evidence: Record<string, FieldEvidence>): Record<string, FieldEvidence> {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key,
    value === original[key] && evidence[key] ? evidence[key] : { kind: evidence[key]?.kind === "AI_ANALYSIS" ? "AI_ANALYSIS" : "ADMIN_EDIT", source: evidence[key]?.kind === "AI_ANALYSIS" ? "Admin-edited AI analysis" : "Admin review", quote: "", originalValue: original[key] ?? "" },
  ]));
}
