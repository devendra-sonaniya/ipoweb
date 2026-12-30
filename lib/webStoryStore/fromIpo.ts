/**
 * Verified IPO record (MongoDB "ipos") → Web Story input. Only values that can be read exactly are used;
 * anything missing, unparseable or ambiguous becomes null ("To be announced" / "—" in the story).
 * Legacy year-less dates ("12 AUG") and GMP without a recorded date are NOT guessed.
 */
import type { StoryCategory, StoryInput } from "./model";

type IpoRecord = Record<string, unknown> & { name?: unknown; slug?: unknown; type?: unknown };

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isoDate = (v: unknown) => {
  const s = str(v);
  return ISO_DATE.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s ? s : null;
};
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function categoryOf(type: unknown): StoryCategory {
  return /\bSME\b/i.test(str(type)) ? "SME" : "MAINBOARD";
}

/** "₹512 – ₹539", "166 - 175", "81" → { min, max } (positive numbers only). */
export function parsePriceBand(v: unknown): StoryInput["price_band"] {
  const n = str(v).replace(/,/g, "").match(/\d+(?:\.\d+)?/g)?.map(Number).filter((x) => x > 0) ?? [];
  if (!n.length || n.length > 2) return null;
  const [min, max] = [Math.min(...n), Math.max(...n)];
  return { min, max };
}

/** "27", "1,000" → 27 / 1000 (whole numbers only). */
export function parseLot(v: unknown): number | null {
  const s = str(v).replace(/,/g, "");
  return /^\d+$/.test(s) && Number(s) > 0 ? Number(s) : null;
}

/** "₹1,100.00 Cr", "108.50 Cr", "290 crore" → number of crore; anything else (lakh, shares) → null. */
export function parseIssueSizeCr(v: unknown): number | null {
  const m = str(v).replace(/,/g, "").match(/^(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(?:cr\.?|crores?)$/i);
  return m && Number(m[1]) > 0 ? Number(m[1]) : null;
}

/** "103.03x", "1.10X", "148.98" → times. */
export function parseSubscription(v: unknown): number | null {
  const m = str(v).match(/^(\d+(?:\.\d+)?)\s*x?$/i);
  return m ? Number(m[1]) : null;
}

/** Latest dated GMP history entry with a numeric value; undated GMP is not used. */
export function latestDatedGmp(history: unknown): StoryInput["gmp"] {
  if (!Array.isArray(history)) return null;
  for (let i = history.length - 1; i >= 0; i--) {
    const h = history[i] as { date?: unknown; value?: unknown } | null;
    const date = isoDate(h?.date);
    const value = str(h?.value ?? "").replace(/[₹,\s]/g, "");
    if (date && /^-?\d+(?:\.\d+)?$/.test(value)) return { value: Number(value), as_of: date };
  }
  return null;
}

/** Company overview text for slide 2, cut at a sentence end within the limit (never mid-word). */
export function overviewText(v: unknown, max = 420): string | null {
  const s = str(v).replace(/\s+/g, " ").replace(/[<>]/g, "");
  if (!s) return null;
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("। "));
  return end > max * 0.5 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(" ")).trimEnd()}…`;
}

const toIso = (v: unknown) => (v instanceof Date && !Number.isNaN(v.getTime()) ? v.toISOString() : typeof v === "string" && Number.isFinite(Date.parse(v)) && /T/.test(v) ? new Date(v).toISOString() : null);

/** Builds the story input for an IPO. Throws if the record has no usable name or slug. */
export function storyInputFromIpo(ipo: IpoRecord): StoryInput {
  const name = str(ipo.name).replace(/\s+IPO$/i, "").replace(/\s+/g, " ");
  const slug = str(ipo.slug);
  if (name.length < 2 || !SLUG.test(slug)) throw new Error("This IPO has no valid name or slug.");
  const subscription = parseSubscription(ipo.subscription);
  const allotment = str(ipo.allotmentLink);
  return {
    name: name.slice(0, 90),
    category: categoryOf(ipo.type),
    slug: slug.slice(0, 80),
    ipo_page_slug: null,
    exchange: str(ipo.listingExchange) || str(ipo.exchange) || null,
    price_band: parsePriceBand(ipo.priceBand),
    lot_size: parseLot(ipo.lotSize),
    issue_size_cr: parseIssueSizeCr(ipo.issueSize),
    gmp: latestDatedGmp(ipo.gmpHistory),
    subscription_total: subscription === null ? null : { times: subscription, as_of: toIso(ipo.subscriptionUpdatedAt) },
    dates: { open: isoDate(ipo.openDate), close: isoDate(ipo.closeDate), allotment: isoDate(ipo.allotmentDate), refund: isoDate(ipo.refundDate), listing: isoDate(ipo.listingDate) },
    allotment_url: /^https:\/\/\S+$/.test(allotment) ? allotment : null,
    overview: overviewText(ipo.companyOverview) ?? overviewText(ipo.businessModel),
    headline: null,
    seo_title: null,
    seo_description: null,
    slides: null,
  };
}
