export const NEWS_CATEGORIES = [
  { slug: "breaking-news", name: "Breaking News" },
  { slug: "ipo-news", name: "IPO News" },
  { slug: "mainboard-ipo", name: "Mainboard IPO" },
  { slug: "sme-ipo", name: "SME IPO" },
  { slug: "stock-market", name: "Stock Market" },
  { slug: "company-results", name: "Company Results" },
  { slug: "corporate-news", name: "Corporate News" },
  { slug: "economy", name: "Economy" },
  { slug: "global-markets", name: "Global Markets" },
  { slug: "ipoweb-analysis", name: "IPOWEB Analysis" },
] as const;

export type NewsCategorySlug = (typeof NEWS_CATEGORIES)[number]["slug"];
export const NEWS_CATEGORY_SLUGS = NEWS_CATEGORIES.map((c) => c.slug) as [NewsCategorySlug, ...NewsCategorySlug[]];

const key = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

export function getNewsCategory(slug: string | undefined | null) {
  return NEWS_CATEGORIES.find((category) => category.slug === slug) ?? null;
}

/** Accepts a display name or slug in any case/spacing ("IPO news", "ipo-news"). */
export function resolveNewsCategory(value: string): NewsCategorySlug | null {
  const wanted = key(value);
  if (!wanted) return null;
  return NEWS_CATEGORIES.find((c) => key(c.name) === wanted || key(c.slug) === wanted)?.slug ?? null;
}

export function newsCategoryName(slug: string) {
  return getNewsCategory(slug)?.name ?? slug;
}
