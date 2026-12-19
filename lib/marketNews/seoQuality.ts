/**
 * Read-only SEO quality checks for Market News (Data Health page and tests). Nothing here writes to
 * the database; every finding is for an admin to review and fix in the News editor.
 */
import { buildNewsArticleJsonLd, effectiveNewsSeo, newsArticleSchemaIssues, SEO_DESCRIPTION_RANGE, SEO_TITLE_RANGE, type NewsArticleSchemaInput } from "./seo";

export type NewsQualitySource = NewsArticleSchemaInput & { status: string; featuredImage: { url: string; alt?: string } };
export type NewsQualityItem = { title: string; slug: string; status: string; detail: string };
export type NewsSeoReport = {
  duplicateTitles: NewsQualityItem[];
  duplicateSlugs: NewsQualityItem[];
  missingDescription: NewsQualityItem[];
  missingImageAlt: NewsQualityItem[];
  invalidCanonical: NewsQualityItem[];
  invalidJsonLd: NewsQualityItem[];
  draftsInSitemap: NewsQualityItem[];
  missingStoredSeo: NewsQualityItem[];
  lengthOutsideTarget: NewsQualityItem[];
};

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const norm = (v: string) => v.trim().replace(/\s+/g, " ").toLowerCase();

export function buildNewsSeoReport(articles: NewsQualitySource[], sitemapSlugs: string[], site: { url: string; name: string; logo: string }): NewsSeoReport {
  const report: NewsSeoReport = { duplicateTitles: [], duplicateSlugs: [], missingDescription: [], missingImageAlt: [], invalidCanonical: [], invalidJsonLd: [], draftsInSitemap: [], missingStoredSeo: [], lengthOutsideTarget: [] };
  const item = (a: NewsQualitySource, detail: string): NewsQualityItem => ({ title: a.title, slug: a.slug, status: a.status, detail });
  const published = articles.filter((a) => a.status === "published");

  const byTitle = new Map<string, NewsQualitySource[]>();
  for (const a of published) {
    const seo = effectiveNewsSeo(a);
    byTitle.set(norm(seo.title), [...(byTitle.get(norm(seo.title)) ?? []), a]);
    if (!seo.description.trim()) report.missingDescription.push(item(a, "No meta description and no summary to generate one from."));
    if (!a.featuredImage.alt?.trim()) report.missingImageAlt.push(item(a, "Featured image has no alt text."));
    if (!SLUG.test(a.slug)) report.invalidCanonical.push(item(a, `Slug "${a.slug}" cannot form a valid canonical URL.`));
    const issues = newsArticleSchemaIssues(buildNewsArticleJsonLd(a, { ...site, articleUrl: `${site.url}/market-news/${a.slug}` }));
    if (issues.length) report.invalidJsonLd.push(item(a, `NewsArticle schema: invalid ${issues.join(", ")}.`));
    const missing = [!a.seoTitle?.trim() && "title", !a.seoDescription?.trim() && "description", !a.seoKeywords?.primary?.trim() && "keywords"].filter(Boolean);
    if (missing.length) report.missingStoredSeo.push(item(a, `No stored ${missing.join(", ")}; generated when the page is displayed. Re-publish to store it.`));
    const t = seo.title.length, d = seo.description.length;
    if (t < SEO_TITLE_RANGE[0] || t > SEO_TITLE_RANGE[1] || d < SEO_DESCRIPTION_RANGE[0] || d > SEO_DESCRIPTION_RANGE[1]) {
      report.lengthOutsideTarget.push(item(a, `Title ${t} chars (target ${SEO_TITLE_RANGE.join("–")}), description ${d} chars (target ${SEO_DESCRIPTION_RANGE.join("–")}).`));
    }
  }
  for (const group of byTitle.values()) if (group.length > 1) for (const a of group) report.duplicateTitles.push(item(a, `Same search title as ${group.length - 1} other article(s).`));

  const bySlug = new Map<string, NewsQualitySource[]>();
  for (const a of articles) bySlug.set(a.slug, [...(bySlug.get(a.slug) ?? []), a]);
  for (const group of bySlug.values()) if (group.length > 1) for (const a of group) report.duplicateSlugs.push(item(a, "Slug used by more than one article."));

  const status = new Map(articles.map((a) => [a.slug, a]));
  for (const slug of sitemapSlugs) {
    const a = status.get(slug);
    if (!a || a.status !== "published") report.draftsInSitemap.push(a ? item(a, `Listed in the sitemap but status is ${a.status}.`) : { title: "(unknown)", slug, status: "missing", detail: "Listed in the sitemap but no such article exists." });
  }
  return report;
}
