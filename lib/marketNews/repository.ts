import "server-only";

import { revalidateTag, unstable_cache } from "next/cache";
import { MongoServerError, ObjectId, type Collection, type Filter, type WithId } from "mongodb";
import { connectToDatabase } from "@/lib/mongodb";
import { isOwnNewsImageURL } from "./cloudinary";
import { newsRequirementIssues, RESERVED_NEWS_SLUGS, slugifyNews, type FieldIssue, type NewsFields, type NewsStatus } from "./schema";
import { effectiveNewsSeo, generateSeoSlug, resolveNewsSeoForSave, typedSeoFrom } from "./seo";
import { newsCategoryName } from "./categories";

export const NEWS_CACHE_TAG = "market-news";
const CACHE_SECONDS = 600;

export type NewsDocument = NewsFields & {
  status: NewsStatus;
  views: number;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

/** Serializable article (dates as ISO strings) for pages, APIs and caches. */
export type NewsArticle = Omit<NewsDocument, "publishedAt" | "createdAt" | "updatedAt"> & {
  id: string;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};
export type NewsListItem = Omit<NewsArticle, "content">;
export type NewsPage = { items: NewsListItem[]; total: number; page: number; pages: number };

export class NewsError extends Error {
  constructor(message: string, public status = 400, public issues: FieldIssue[] = []) { super(message); }
}

declare global {
  var __newsIndexesPromise: Promise<void> | undefined;
}

async function newsCollection(): Promise<Collection<NewsDocument>> {
  const db = await connectToDatabase();
  const collection = db.collection<NewsDocument>("market_news");
  globalThis.__newsIndexesPromise ??= Promise.all([
    collection.createIndex({ slug: 1 }, { unique: true, name: "news_slug_unique" }),
    collection.createIndex({ status: 1, publishedAt: -1 }, { name: "news_status_published" }),
    collection.createIndex({ category: 1, publishedAt: -1 }, { name: "news_category_published" }),
    collection.createIndex({ isFeatured: 1, publishedAt: -1 }, { name: "news_featured_published" }),
    collection.createIndex({ status: 1, views: -1 }, { name: "news_status_views" }),
  ]).then(() => undefined).catch((error) => { globalThis.__newsIndexesPromise = undefined; throw error; });
  await globalThis.__newsIndexesPromise;
  return collection;
}

function toArticle(doc: WithId<NewsDocument>): NewsArticle {
  const { _id, publishedAt, createdAt, updatedAt, ...rest } = doc;
  return {
    ...rest,
    relatedIpoIds: rest.relatedIpoIds ?? [], // older articles were saved before this field existed
    id: _id.toHexString(),
    publishedAt: publishedAt ? publishedAt.toISOString() : null,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}
const listProjection = { content: 0 } as const;
const PUBLISHED = { status: "published" as const };
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function searchFilter(q?: string): Filter<NewsDocument> {
  const term = q?.trim().slice(0, 100);
  if (!term) return {};
  const pattern = { $regex: escapeRegex(term), $options: "i" };
  return { $or: [{ title: pattern }, { summary: pattern }, { tags: pattern }] };
}

/* ---------------- Public (published only, cached) ---------------- */

const cached = <A extends unknown[], R>(fn: (...args: A) => Promise<R>, key: string) =>
  unstable_cache(fn, ["market-news", key], { tags: [NEWS_CACHE_TAG], revalidate: CACHE_SECONDS });

export const getPublishedNewsPage = cached(async (options: { category?: string; q?: string; page?: number; limit?: number }): Promise<NewsPage> => {
  const limit = Math.min(Math.max(options.limit ?? 12, 1), 48);
  const page = Math.min(Math.max(Math.floor(options.page ?? 1), 1), 500);
  const collection = await newsCollection();
  const filter: Filter<NewsDocument> = { ...PUBLISHED, ...(options.category ? { category: options.category as NewsDocument["category"] } : {}), ...searchFilter(options.q) };
  const [total, docs] = await Promise.all([
    collection.countDocuments(filter),
    collection.find(filter, { projection: listProjection }).sort({ publishedAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
  ]);
  return { items: docs.map(toArticle), total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}, "page");

export const getFeaturedNews = cached(async (): Promise<NewsListItem | null> => {
  const collection = await newsCollection();
  const doc = await collection.findOne({ ...PUBLISHED, isFeatured: true }, { projection: listProjection, sort: { publishedAt: -1 } })
    ?? await collection.findOne(PUBLISHED, { projection: listProjection, sort: { publishedAt: -1 } });
  return doc ? toArticle(doc) : null;
}, "featured");

export const getBreakingNews = cached(async (limit: number = 5): Promise<NewsListItem[]> => {
  const collection = await newsCollection();
  return (await collection.find({ ...PUBLISHED, isBreaking: true }, { projection: listProjection }).sort({ publishedAt: -1 }).limit(limit).toArray()).map(toArticle);
}, "breaking");

/** Most-viewed articles published in the last 30 days (only real recorded views). */
export const getTrendingNews = cached(async (limit: number = 5): Promise<NewsListItem[]> => {
  const collection = await newsCollection();
  const since = new Date(Date.now() - 30 * 86_400_000);
  return (await collection.find({ ...PUBLISHED, views: { $gt: 0 }, publishedAt: { $gte: since } }, { projection: listProjection })
    .sort({ views: -1, publishedAt: -1 }).limit(limit).toArray()).map(toArticle);
}, "trending");

export const getPublishedNewsBySlug = cached(async (slug: string): Promise<NewsArticle | null> => {
  if (!/^[a-z0-9-]{1,100}$/.test(slug)) return null;
  const doc = await (await newsCollection()).findOne({ ...PUBLISHED, slug });
  return doc ? toArticle(doc) : null;
}, "slug");

export const getRelatedNews = cached(async (category: string, excludeSlug: string, limit: number = 4): Promise<NewsListItem[]> => {
  const collection = await newsCollection();
  return (await collection.find({ ...PUBLISHED, category: category as NewsDocument["category"], slug: { $ne: excludeSlug } }, { projection: listProjection })
    .sort({ publishedAt: -1 }).limit(limit).toArray()).map(toArticle);
}, "related");

/** Published articles linked to one IPO (by the IPO record's _id), newest first. Drafts never match. */
export const getPublishedNewsForIpo = cached(async (ipoId: string, limit: number = 5): Promise<NewsListItem[]> => {
  if (!/^[a-f0-9]{24}$/.test(ipoId)) return [];
  const collection = await newsCollection();
  return (await collection.find({ ...PUBLISHED, relatedIpoIds: ipoId }, { projection: listProjection })
    .sort({ publishedAt: -1, _id: -1 }).limit(Math.min(Math.max(limit, 1), 20)).toArray()).map(toArticle);
}, "ipo-news");

/** Homepage Breaking News: breaking items (flag or category) first, then latest published, de-duplicated. */
export const getHomepageBreakingNews = cached(async (limit: number = 3): Promise<NewsListItem[]> => {
  const collection = await newsCollection();
  const priority = await collection.find({ ...PUBLISHED, $or: [{ isBreaking: true }, { category: "breaking-news" }] }, { projection: listProjection })
    .sort({ publishedAt: -1 }).limit(limit).toArray();
  const rest = priority.length >= limit ? [] : await collection.find({ ...PUBLISHED, _id: { $nin: priority.map((d) => d._id) } }, { projection: listProjection })
    .sort({ publishedAt: -1 }).limit(limit - priority.length).toArray();
  return [...priority, ...rest].map(toArticle);
}, "home-breaking");

/** Latest published news in the given categories (e.g. IPO-related). */
export const getLatestNewsInCategories = cached(async (categories: string[], limit: number = 6, excludeSlugs: string[] = []): Promise<NewsListItem[]> => {
  const collection = await newsCollection();
  return (await collection.find({ ...PUBLISHED, category: { $in: categories as NewsDocument["category"][] }, slug: { $nin: excludeSlugs } }, { projection: listProjection })
    .sort({ publishedAt: -1 }).limit(limit).toArray()).map(toArticle);
}, "home-categories");

export async function getPublishedNewsForSitemap() {
  const collection = await newsCollection();
  return collection.find(PUBLISHED, { projection: { slug: 1, updatedAt: 1, publishedAt: 1, category: 1 } }).sort({ publishedAt: -1 }).limit(5000).toArray();
}

/** Google News sitemap (read only): published articles whose publish time is within the window (newest first). */
export async function getRecentPublishedNews(since: Date, limit = 1000) {
  const collection = await newsCollection();
  const docs = await collection.find({ ...PUBLISHED, publishedAt: { $gte: since } }, { projection: { _id: 0, slug: 1, title: 1, summary: 1, content: 1, publishedAt: 1 } })
    .sort({ publishedAt: -1 }).limit(limit).toArray();
  return docs.filter((d) => d.publishedAt).map((d) => ({ slug: d.slug, title: d.title, summary: d.summary, content: d.content, publishedAt: d.publishedAt!.toISOString() }));
}

/** Data Health (read only): non-archived articles with the fields the SEO checks need. */
export async function adminNewsForSeoQuality() {
  const collection = await newsCollection();
  const docs = await collection.find({ status: { $ne: "archived" } }, { projection: { _id: 0, title: 1, slug: 1, status: 1, category: 1, summary: 1, content: 1, tags: 1, author: 1, featuredImage: 1, sourceUrl: 1, seoTitle: 1, seoDescription: 1, seoKeywords: 1, seoSource: 1, seoManualFields: 1, publishedAt: 1, updatedAt: 1 } }).limit(5000).toArray();
  return docs.map((d) => ({ ...d, publishedAt: d.publishedAt ? d.publishedAt.toISOString() : null, updatedAt: d.updatedAt.toISOString() }));
}

export async function incrementNewsViews(slug: string) {
  if (!/^[a-z0-9-]{1,100}$/.test(slug)) return false;
  const result = await (await newsCollection()).updateOne({ ...PUBLISHED, slug }, { $inc: { views: 1 } });
  return result.matchedCount > 0;
}

/* ---------------- Admin (all statuses, uncached) ---------------- */

export function revalidateNews() {
  revalidateTag(NEWS_CACHE_TAG, { expire: 0 });
}

function objectId(id: string) {
  if (!/^[a-f0-9]{24}$/i.test(id)) throw new NewsError("Invalid news id.", 400);
  return new ObjectId(id);
}

export async function adminListNews(options: { q?: string; status?: string; category?: string; page?: number }) {
  const collection = await newsCollection();
  const limit = 25;
  const page = Math.max(1, Math.floor(options.page ?? 1));
  const filter: Filter<NewsDocument> = {
    ...(options.status && ["draft", "published", "archived"].includes(options.status) ? { status: options.status as NewsStatus } : {}),
    ...(options.category ? { category: options.category as NewsDocument["category"] } : {}),
    ...searchFilter(options.q),
  };
  const [total, docs, counts] = await Promise.all([
    collection.countDocuments(filter),
    collection.find(filter, { projection: listProjection }).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
    collection.aggregate<{ _id: NewsStatus; count: number }>([{ $group: { _id: "$status", count: { $sum: 1 } } }]).toArray(),
  ]);
  const stats = { total: 0, published: 0, draft: 0, archived: 0 };
  for (const { _id, count } of counts) { stats.total += count; if (_id in stats) stats[_id] = count; }
  return { items: docs.map(toArticle), total, page, pages: Math.max(1, Math.ceil(total / limit)), stats };
}

export async function adminGetNews(id: string) {
  const doc = await (await newsCollection()).findOne({ _id: objectId(id) });
  if (!doc) throw new NewsError("News article not found.", 404);
  return toArticle(doc);
}

function assertSavable(fields: NewsFields, intent: "draft" | "publish") {
  const issues = newsRequirementIssues(fields, intent);
  if (fields.featuredImage.url && !isOwnNewsImageURL(fields.featuredImage.url)) {
    issues.push({ field: "featuredImage.url", message: "Featured image must be uploaded through the Market News uploader." });
  }
  if (issues.length) throw new NewsError(intent === "publish" ? "Complete the required fields before publishing." : "Correct the highlighted fields.", 422, issues);
}

/** Exported for tests (works with any object that implements findOne). */
export async function uniqueSlug(collection: Collection<NewsDocument>, fields: NewsFields, excludeId?: ObjectId) {
  const explicit = Boolean(fields.slug);
  // New articles get a short, readable slug; an explicit (or already saved) slug is kept as is.
  const base = fields.slug || generateSeoSlug(fields.title) || slugifyNews(fields.title) || `news-${Date.now().toString(36)}`;
  let candidate = RESERVED_NEWS_SLUGS.has(base) ? `${base}-news` : base;
  for (let suffix = 2; await collection.findOne({ slug: candidate, ...(excludeId ? { _id: { $ne: excludeId } } : {}) }, { projection: { _id: 1 } }); suffix++) {
    if (explicit) throw new NewsError("Another article already uses this slug.", 409, [{ field: "slug", message: "Slug is already in use." }]);
    candidate = `${base}-${suffix}`;
  }
  return candidate;
}

/** Titles (as shown in search results) used by other non-archived articles, normalised. */
async function takenSeoTitles(collection: Collection<NewsDocument>, excludeId?: ObjectId) {
  const others = await collection.find({ status: { $ne: "archived" }, ...(excludeId ? { _id: { $ne: excludeId } } : {}) }, { projection: { _id: 0, title: 1, summary: 1, seoTitle: 1 } }).limit(10_000).toArray();
  return new Set(others.map((o) => effectiveNewsSeo({ title: o.title, summary: o.summary ?? "", content: "", seoTitle: o.seoTitle }).title.trim().replace(/\s+/g, " ").toLowerCase()));
}

/** Automatic SEO on save: typed values are kept, empty ones generated; a typed duplicate title is rejected. */
/** Exported for tests (works with any object that implements find().limit().toArray()). */
export async function withSeo(collection: Collection<NewsDocument>, fields: NewsFields, now: Date, excludeId?: ObjectId): Promise<NewsFields> {
  const dateLabel = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }).format(now);
  const { issues, values } = resolveNewsSeoForSave(fields, {
    takenTitles: await takenSeoTitles(collection, excludeId),
    labels: [fields.category ? newsCategoryName(fields.category) : "", dateLabel],
  });
  if (issues.length) throw new NewsError("Another article already uses this SEO title.", 409, issues);
  return { ...fields, ...values };
}

export async function createNews(input: NewsFields, intent: "draft" | "publish") {
  assertSavable(input, intent);
  const collection = await newsCollection();
  const now = new Date();
  const fields = await withSeo(collection, input, now);
  const doc: NewsDocument = {
    ...fields,
    slug: await uniqueSlug(collection, fields),
    status: intent === "publish" ? "published" : "draft",
    views: 0,
    publishedAt: intent === "publish" ? now : null,
    createdAt: now,
    updatedAt: now,
  };
  try {
    const { insertedId } = await collection.insertOne(doc);
    revalidateNews();
    return toArticle({ ...doc, _id: insertedId });
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) throw new NewsError("Another article already uses this slug.", 409);
    throw error;
  }
}

export async function updateNews(id: string, input: NewsFields, intent: "draft" | "publish") {
  assertSavable(input, intent);
  const collection = await newsCollection();
  const _id = objectId(id);
  const existing = await collection.findOne({ _id }, { projection: { publishedAt: 1, status: 1 } });
  if (!existing) throw new NewsError("News article not found.", 404);
  const now = new Date();
  const fields = await withSeo(collection, input, now, _id);
  const slug = await uniqueSlug(collection, fields, _id);
  try {
    const result = await collection.findOneAndUpdate({ _id }, { $set: {
      ...fields, slug,
      status: intent === "publish" ? "published" : "draft",
      publishedAt: intent === "publish" ? (existing.publishedAt ?? now) : existing.publishedAt,
      updatedAt: now,
    } }, { returnDocument: "after" });
    if (!result) throw new NewsError("News article not found.", 404);
    revalidateNews();
    return toArticle(result);
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) throw new NewsError("Another article already uses this slug.", 409);
    throw error;
  }
}

export const NEWS_ACTIONS = ["publish", "unpublish", "archive", "restore", "feature", "unfeature", "breaking", "unbreaking"] as const;
export type NewsAction = (typeof NEWS_ACTIONS)[number];

export async function applyNewsAction(id: string, action: NewsAction) {
  const collection = await newsCollection();
  const _id = objectId(id);
  const existing = await collection.findOne({ _id });
  if (!existing) throw new NewsError("News article not found.", 404);
  const now = new Date();
  let set: Partial<NewsDocument>;
  switch (action) {
    case "publish": {
      const { _id: _ignored, status: _s, views: _v, publishedAt: _p, createdAt: _c, updatedAt: _u, ...fields } = existing;
      void _ignored; void _s; void _v; void _p; void _c; void _u;
      assertSavable(fields, "publish");
      // Quick publish from the list: automatic fields are regenerated from the current text; manual fields are kept.
      const seo = await withSeo(collection, { ...fields, ...typedSeoFrom(existing) }, now, _id);
      set = { status: "published", publishedAt: existing.publishedAt ?? now, seoTitle: seo.seoTitle, seoDescription: seo.seoDescription, seoKeywords: seo.seoKeywords, seoSource: seo.seoSource, seoManualFields: seo.seoManualFields };
      break;
    }
    case "unpublish": case "restore": set = { status: "draft" }; break;
    case "archive": set = { status: "archived" }; break;
    case "feature": case "unfeature": set = { isFeatured: action === "feature" }; break;
    case "breaking": case "unbreaking": set = { isBreaking: action === "breaking" }; break;
  }
  const result = await collection.findOneAndUpdate({ _id }, { $set: { ...set, updatedAt: now } }, { returnDocument: "after", projection: listProjection });
  revalidateNews();
  return toArticle(result!);
}

/** Permanent deletion; archiving is the default, non-destructive path. */
export async function deleteNews(id: string) {
  const result = await (await newsCollection()).deleteOne({ _id: objectId(id) });
  if (!result.deletedCount) throw new NewsError("News article not found.", 404);
  revalidateNews();
}
