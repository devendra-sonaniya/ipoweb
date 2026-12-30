import { z } from "zod";
import { NEWS_CATEGORY_SLUGS } from "./categories";

export const NEWS_STATUSES = ["draft", "published", "archived"] as const;
export type NewsStatus = (typeof NEWS_STATUSES)[number];
export const DEFAULT_NEWS_AUTHOR = "IPOWEB News Desk";
/** Static segments under /market-news that an article slug must not shadow. */
export const RESERVED_NEWS_SLUGS = new Set(["category", "search", "page", "feed", "sitemap"]);

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const HTML_TAGS = /<\/?[a-z][^>]*>/gi;

/** Plain-text sanitizer: strips HTML tags and control characters, keeps all Unicode (Hindi) text. */
export function sanitizeText(value: string) {
  return value.replace(/\r\n?/g, "\n").replace(HTML_TAGS, "").replace(CONTROL_CHARS, "").replace(/\n{3,}/g, "\n\n").trim();
}
export function sanitizeLine(value: string) {
  return sanitizeText(value).replace(/\s+/g, " ");
}

export function slugifyNews(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100).replace(/-+$/, "");
}

const line = (max: number, label: string) =>
  z.string().transform(sanitizeLine).pipe(z.string().max(max, `${label} must be at most ${max} characters.`));
const text = (max: number, label: string) =>
  z.string().transform(sanitizeText).pipe(z.string().max(max, `${label} must be at most ${max} characters.`));

const httpURL = (label: string) => line(500, label).refine((value) => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch { return false; }
}, `${label} must be a valid http(s) URL.`);

const relatedURL = line(500, "Related link URL").refine((value) =>
  /^\/(?!\/)[^\s]*$/.test(value) || /^https:\/\/[^\s/]+\.[^\s]+$/.test(value),
"Related link URL must be an internal path like /ipo/name or an https URL.");

export const NewsFieldsSchema = z.object({
  title: line(200, "Headline"),
  slug: line(100, "Slug").refine((v) => !v || (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v) && !RESERVED_NEWS_SLUGS.has(v)),
    "Slug may contain only lowercase letters, numbers and single hyphens, and cannot be a reserved word."),
  category: z.union([z.enum(NEWS_CATEGORY_SLUGS), z.literal("")]),
  summary: text(600, "Summary"),
  content: text(50_000, "Article"),
  tags: z.array(line(40, "Tag")).max(15, "Use at most 15 tags.")
    .transform((tags) => [...new Set(tags.map((t) => t.replace(/^#/, "")).filter(Boolean))]),
  highlights: z.array(text(400, "Highlight")).max(10, "Use at most 10 key highlights.")
    .transform((items) => items.filter(Boolean)),
  featuredImage: z.object({
    url: httpURL("Image URL"),
    alt: line(200, "Image alt text"),
    publicId: line(200, "Image id").default(""),
    width: z.number().int().min(0).max(20_000).default(0),
    height: z.number().int().min(0).max(20_000).default(0),
  }),
  sourceName: line(120, "Source name"),
  sourceUrl: httpURL("Source URL"),
  author: line(80, "Author").transform((v) => v || DEFAULT_NEWS_AUTHOR),
  seoTitle: line(120, "SEO title"),
  seoDescription: line(220, "SEO description"),
  /** Optional: generated automatically on save when empty (lib/marketNews/seo.ts). */
  seoKeywords: z.object({
    primary: line(80, "Primary keyword"),
    secondary: z.array(line(60, "Secondary keyword")).max(6, "Use at most 6 secondary keywords.")
      .transform((items) => [...new Set(items.filter(Boolean))]),
  }).default({ primary: "", secondary: [] }),
  /** Set by the server on save ("manual" when any SEO field was typed); the client value is ignored. */
  seoSource: z.enum(["auto", "manual", "ai"]).default("auto"),
  /** Which SEO fields the admin typed (kept as written); all others are regenerated on every save. Set by the server. */
  seoManualFields: z.array(z.enum(["title", "description", "keywords"])).max(3).default([]),
  relatedLinks: z.array(z.object({ label: line(100, "Related link label").pipe(z.string().min(1, "Related link label is required.")), url: relatedURL }))
    .max(10, "Use at most 10 related links."),
  /**
   * Optional: IPOs this article is about (MongoDB _id of each IPO record, 24 hex characters). Shown as
   * "Related IPOs" on the article and as news on those IPO pages. Older articles without it read as [].
   */
  relatedIpoIds: z.array(z.string().trim().toLowerCase().regex(/^[a-f0-9]{24}$/, "Related IPO id is invalid."))
    .max(10, "Select at most 10 related IPOs.").default([])
    .transform((ids) => [...new Set(ids)]),
  isFeatured: z.boolean(),
  isBreaking: z.boolean(),
});

export type NewsFields = z.output<typeof NewsFieldsSchema>;
export type NewsFieldsInput = z.input<typeof NewsFieldsSchema>;
export type FieldIssue = { field: string; message: string };

export function emptyNewsFields(): NewsFields {
  return {
    title: "", slug: "", category: "", summary: "", content: "", tags: [], highlights: [],
    featuredImage: { url: "", alt: "", publicId: "", width: 0, height: 0 },
    sourceName: "", sourceUrl: "", author: DEFAULT_NEWS_AUTHOR, seoTitle: "", seoDescription: "",
    seoKeywords: { primary: "", secondary: [] }, seoSource: "auto", seoManualFields: [],
    relatedLinks: [], relatedIpoIds: [], isFeatured: false, isBreaking: false,
  };
}

export function parseNewsFields(input: unknown): { fields: NewsFields; issues: [] } | { fields: null; issues: FieldIssue[] } {
  const result = NewsFieldsSchema.safeParse(input);
  if (result.success) return { fields: result.data, issues: [] };
  return { fields: null, issues: result.error.issues.map((i) => ({ field: i.path.join(".") || "form", message: i.message })) };
}

/** Requirements for saving a draft (minimal) or publishing (complete article + uploaded image). */
export function newsRequirementIssues(fields: NewsFields, intent: "draft" | "publish"): FieldIssue[] {
  const issues: FieldIssue[] = [];
  const need = (ok: boolean, field: string, message: string) => { if (!ok) issues.push({ field, message }); };
  need(fields.title.length >= 5, "title", "Headline is required (at least 5 characters).");
  if (intent === "draft") return issues;
  need(Boolean(fields.category), "category", "Category is required.");
  need(fields.summary.length >= 20, "summary", "Summary is required (at least 20 characters).");
  need(fields.content.length >= 50, "content", "Article is required (at least 50 characters).");
  need(Boolean(fields.featuredImage.url), "featuredImage.url", "Upload a featured image before publishing.");
  need(fields.featuredImage.alt.length >= 5, "featuredImage.alt", "Image alt text is required (at least 5 characters).");
  if (fields.category !== "ipoweb-analysis") {
    need(Boolean(fields.sourceName), "sourceName", "Source name is required for news (not for IPOWEB Analysis).");
    need(Boolean(fields.sourceUrl), "sourceUrl", "Source URL is required for news (not for IPOWEB Analysis).");
  }
  return issues;
}

/** GMP and grey-market figures are unofficial; pages must label them. */
export function mentionsUnofficialData(...values: string[]) {
  return values.some((value) => /\bGMP\b|grey[\s-]?market|gray[\s-]?market|ग्रे\s?मार्केट/i.test(value));
}
