import { newsLanguage } from "./seo";

/** Google News sitemaps list only articles published in the last two days. */
export const NEWS_SITEMAP_WINDOW_MS = 2 * 24 * 60 * 60 * 1000;
export const NEWS_PUBLICATION_NAME = "IPOWEB";

export type NewsSitemapItem = { slug: string; title: string; summary: string; content?: string; publishedAt: string };

const xml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/**
 * Google News sitemap XML (https://www.google.com/schemas/sitemap-news/0.9). Only items whose real
 * publish time falls inside the window are written; language is detected from each article's text.
 */
export function buildNewsSitemapXml(items: NewsSitemapItem[], siteUrl: string, now = new Date()): string {
  const since = now.getTime() - NEWS_SITEMAP_WINDOW_MS;
  const entries = items
    .filter((item) => item.slug && item.title && Number.isFinite(Date.parse(item.publishedAt)) && Date.parse(item.publishedAt) >= since && Date.parse(item.publishedAt) <= now.getTime())
    .map((item) => `<url><loc>${xml(`${siteUrl}/market-news/${item.slug}`)}</loc><news:news><news:publication><news:name>${NEWS_PUBLICATION_NAME}</news:name><news:language>${newsLanguage(item)}</news:language></news:publication><news:publication_date>${xml(new Date(item.publishedAt).toISOString())}</news:publication_date><news:title>${xml(item.title)}</news:title></news:news></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${entries.join("\n")}${entries.length ? "\n" : ""}</urlset>\n`;
}
