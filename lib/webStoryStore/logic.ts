/** Pure Web Story store rules (no database, no network): editing, slugs, template input, summaries. */
import { validateStoryInput } from "@/scripts/web-stories/story.mjs";
import { EXAMPLE_STORY_SLUGS } from "@/lib/webStories";
import type { StoryInput, StorySummary, WebStoryDocument } from "./model";
import { manualProblems, newsProblems, normaliseManual, normaliseNews, STORY_TYPES, storyTypeOf, type ManualContent, type NewsContent, type StoryType } from "./storyTypes";
import { STORY_CATEGORIES } from "./model";

export class StoryError extends Error {
  constructor(message: string, public status = 400, public issues: string[] = []) { super(message); }
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const isValidSlug = (s: unknown): s is string => typeof s === "string" && s.length <= 80 && SLUG.test(s);
/** Fictional/test stories (scripts/web-stories/examples) can never be stored or published. */
export const isFictionalSlug = (s: string) => EXAMPLE_STORY_SLUGS.has(s);

/** First free slug: base, base-2, base-3 … (max 80 chars). */
export function uniqueSlug(base: string, taken: ReadonlySet<string>) {
  const clean = base.slice(0, 74).replace(/-+$/, "");
  if (!taken.has(clean)) return clean;
  for (let n = 2; n < 1000; n++) if (!taken.has(`${clean}-${n}`)) return `${clean}-${n}`;
  throw new StoryError("Could not find a free story slug.", 409);
}

/** Template input with the store's dates (published date kept from the first publish). */
export function templateInput(input: StoryInput, dates: { publishedAt: Date | null; updatedAt: Date }) {
  return { ...input, published_at: (dates.publishedAt ?? dates.updatedAt).toISOString(), updated_at: dates.updatedAt.toISOString() };
}

/** Problems that block saving (structure/limits) — the same rules the template uses. */
export function inputProblems(input: StoryInput) {
  return validateStoryInput(templateInput(input, { publishedAt: null, updatedAt: new Date("2026-01-01T00:00:00Z") }));
}

const EDITABLE = ["category", "exchange", "price_band", "lot_size", "issue_size_cr", "gmp", "subscription_total", "dates", "allotment_url", "overview", "headline", "seo_title", "seo_description", "slides"] as const;

/**
 * Applies an admin edit. Name and IPO link come from the IPO record and are not editable; the slug can
 * change only while the story has never been published (the public URL must stay stable).
 */
export function applyEdit(doc: Pick<WebStoryDocument, "input" | "publishedAt">, patch: Record<string, unknown>): StoryInput {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) throw new StoryError("Invalid story fields.");
  if (!doc.input) throw new StoryError("This story has no IPO data.", 422);
  const next: StoryInput = { ...doc.input };
  for (const key of Object.keys(patch)) {
    if (key === "slug") {
      if (patch.slug === doc.input.slug) continue;
      if (doc.publishedAt) throw new StoryError("The URL slug cannot change after the story has been published.", 422);
      if (!isValidSlug(patch.slug)) throw new StoryError("Slug: lowercase letters, numbers and single hyphens (max 80).", 422);
      if (isFictionalSlug(patch.slug)) throw new StoryError("This slug is reserved for test stories.", 422);
      next.slug = patch.slug;
      continue;
    }
    if (!(EDITABLE as readonly string[]).includes(key)) throw new StoryError(`Field "${key}" cannot be edited.`, 422);
    (next as Record<string, unknown>)[key] = patch[key] === "" ? null : patch[key];
  }
  if (!STORY_CATEGORIES.includes(next.category)) throw new StoryError("Category must be MAINBOARD or SME.", 422);
  const problems = inputProblems(next);
  if (problems.length) throw new StoryError("Correct the highlighted story fields.", 422, problems);
  return next;
}

const CATEGORY_LABEL = (c: string) => (c === "SME" ? "SME IPO" : c === "MAINBOARD" ? "Mainboard IPO" : c);
type AnyDoc = WebStoryDocument & { _id: { toHexString(): string } };

/** Title, category and images of a story of any type (working copy). */
export function storyView(doc: Pick<WebStoryDocument, "storyType" | "input" | "content">) {
  const type = storyTypeOf(doc);
  if (type === "MANUAL_IMAGE") {
    const c = doc.content as ManualContent;
    const cover = c.slides[c.coverIndex] ?? c.slides[0] ?? null;
    return { type, title: c.title || "Untitled image story", category: c.category, description: c.seoDescription || c.description || "", coverUrl: cover?.url ?? null, slideCount: c.slides.length, imageIds: c.slides.map((s) => s.publicId) };
  }
  if (type === "NEWS") {
    const c = doc.content as NewsContent;
    return { type, title: c.headline || "Untitled news story", category: c.category, description: c.seoDescription || c.summary || "", coverUrl: c.cover?.url ?? null, slideCount: c.slides.length + 2, imageIds: [c.cover?.publicId, ...c.slides.map((s) => s.image?.publicId)].filter((x): x is string => Boolean(x)) };
  }
  const i = doc.input as StoryInput;
  return { type, title: i.name, category: i.category, description: i.seo_description ?? "", coverUrl: null, slideCount: 6, imageIds: (i.slides ?? []).map((s) => s?.background ?? "").filter(Boolean) };
}

export function summaryOf(doc: AnyDoc): StorySummary {
  const v = storyView(doc);
  const working = v.type === "IPO_AUTO" ? doc.input : doc.content;
  const published = v.type === "IPO_AUTO" ? doc.published?.input : doc.published?.content;
  return {
    id: doc._id.toHexString(), slug: doc.slug, storyType: v.type, ipoSlug: doc.ipoSlug ?? doc.relatedIpo?.slug ?? null, name: v.title, category: v.category, categoryLabel: CATEGORY_LABEL(v.category), status: doc.status,
    hasUnpublishedChanges: doc.status === "published" && Boolean(doc.published) && JSON.stringify(published) !== JSON.stringify(working),
    wasPublished: Boolean(doc.publishedAt), coverUrl: v.coverUrl ?? doc.published?.posterUrl ?? null, slideCount: v.slideCount,
    publishedAt: doc.publishedAt?.toISOString() ?? null, lastPublishedAt: doc.lastPublishedAt?.toISOString() ?? null,
    updatedAt: doc.updatedAt.toISOString(), createdAt: doc.createdAt.toISOString(),
    createdBy: doc.createdBy ?? null, updatedBy: doc.updatedBy ?? null, publishedBy: doc.publishedBy ?? null,
    lastValidation: doc.lastValidation ? { ...doc.lastValidation, at: doc.lastValidation.at.toISOString() } : null,
  };
}

/** Dashboard counts. Scheduling is not supported, so there is no scheduled count. */
export function storyCounts(rows: StorySummary[]) {
  return {
    total: rows.length, published: rows.filter((r) => r.status === "published").length, drafts: rows.filter((r) => r.status === "draft").length,
    unpublished: rows.filter((r) => r.status === "draft" && r.wasPublished).length,
    byType: Object.fromEntries(STORY_TYPES.map((t) => [t, rows.filter((r) => r.storyType === t).length])) as Record<StoryType, number>,
  };
}

export const STORY_FILTERS = ["all", "IPO_AUTO", "MANUAL_IMAGE", "NEWS", "draft", "published", "unpublished"] as const;
export type StoryFilter = (typeof STORY_FILTERS)[number];
export const PAGE_SIZE = 20;
/** Dashboard filter + search + pagination ("unpublished" = was published, now taken down). */
export function filterStories(rows: StorySummary[], opts: { filter?: string | null; q?: string | null; page?: number | string | null }) {
  const filter = (STORY_FILTERS as readonly string[]).includes(opts.filter ?? "") ? (opts.filter as StoryFilter) : "all";
  const q = (opts.q ?? "").trim().toLowerCase().slice(0, 100);
  const matched = rows.filter((r) => {
    if (filter === "draft" && r.status !== "draft") return false;
    if (filter === "published" && r.status !== "published") return false;
    if (filter === "unpublished" && !(r.status === "draft" && r.wasPublished)) return false;
    if ((STORY_TYPES as readonly string[]).includes(filter) && r.storyType !== filter) return false;
    return !q || r.name.toLowerCase().includes(q) || r.slug.includes(q) || r.categoryLabel.toLowerCase().includes(q);
  });
  const pages = Math.max(1, Math.ceil(matched.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(opts.page) || 1)));
  return { filter, q, page, pages, total: matched.length, stories: matched.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) };
}

/** Admin edit of a Manual/News working copy: normalised, structure-checked (completeness is checked at Publish). */
export function applyContentEdit(type: Exclude<StoryType, "IPO_AUTO">, raw: unknown): ManualContent | NewsContent {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new StoryError("Invalid story fields.");
  const content = type === "MANUAL_IMAGE" ? normaliseManual(raw) : normaliseNews(raw);
  const problems = type === "MANUAL_IMAGE" ? manualProblems(content as ManualContent, { forPublish: false }) : newsProblems(content as NewsContent, { forPublish: false });
  if (problems.length) throw new StoryError("Correct the highlighted story fields.", 422, problems);
  return content;
}

/** Slug change rule for every type: free while never published (the public URL must stay stable). */
export function checkSlugChange(current: string, next: unknown, everPublished: boolean) {
  if (next === undefined || next === current) return current;
  if (everPublished) throw new StoryError("The URL slug cannot change after the story has been published.", 422);
  if (!isValidSlug(next)) throw new StoryError("Slug: lowercase letters, numbers and single hyphens (max 80).", 422);
  if (isFictionalSlug(next)) throw new StoryError("This slug is reserved for test stories.", 422);
  return next;
}

/** URL slug from a title (ASCII letters/digits; falls back to "story"). */
export function slugify(title: string) {
  const s = title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70).replace(/-+$/, "");
  return s || "story";
}
