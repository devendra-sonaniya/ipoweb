import "server-only";
import { revalidateTag, unstable_cache } from "next/cache";
import { MongoServerError, ObjectId, type Collection } from "mongodb";
import { connectToDatabase } from "@/lib/mongodb";
import { defaultSlides, SLIDE_IDS, storyTitle } from "@/scripts/web-stories/story.mjs";
import { applyContentEdit, applyEdit, checkSlugChange, filterStories, isFictionalSlug, slugify, StoryError, storyCounts, storyView, summaryOf, templateInput, uniqueSlug } from "./logic";
import { storyInputFromIpo } from "./fromIpo";
import { runContentPublishPipeline, runPublishPipeline, type PublishDeps } from "./publish";
import { AUDIT_COLLECTION, STORIES_CACHE_TAG, STORIES_COLLECTION, type WebStoryDocument } from "./model";
import { imageChanges, recordAudit, type AuditAction, type AuditEntry, type AuditSink } from "./audit";
import { approvalProblems, qualityReport, type PublishApproval, type QualityContext, type QualityReport } from "./quality";
import { emptyManualContent, emptyNewsContent, MANUAL_CATEGORIES, marketNewsSlug, NEWS_CATEGORIES, storyTypeOf, type ManualContent, type NewsContent, type StoryType } from "./storyTypes";
import { manualTitle, newsDescription, newsTitle } from "./templates";

type Col = Collection<WebStoryDocument>;
type IpoCol = Collection<Record<string, unknown>>;
type NewsCol = Collection<Record<string, unknown>>;
/** Optional collaborators (tests pass in-memory fakes; production uses the database). */
export type StoreDeps = { col?: Col; ipos?: IpoCol; news?: NewsCol; audit?: AuditSink | null; now?: Date; actor?: string | null };

/** Read access: never creates indexes or collections (public pages must not write to the database). */
async function readCollection(): Promise<Col> {
  return (await connectToDatabase()).collection<WebStoryDocument>(STORIES_COLLECTION);
}

declare global { var __webStoryIndexes: Promise<void> | undefined; }
/**
 * Write access: indexes are created on the first admin write only. createIndex is idempotent (an existing index
 * with the same name and keys is left as it is); no document is rewritten.
 */
async function writeCollection(): Promise<Col> {
  const col = await readCollection();
  globalThis.__webStoryIndexes ??= (async () => {
    const db = await connectToDatabase();
    await Promise.all([
      col.createIndex({ slug: 1 }, { unique: true, name: "web_story_slug_unique" }),
      col.createIndex({ status: 1, lastPublishedAt: -1 }, { name: "web_story_status_published" }),
      col.createIndex({ ipoId: 1, status: 1 }, { name: "web_story_ipo_status" }),
      col.createIndex({ storyType: 1, status: 1 }, { name: "web_story_type_status" }),
      col.createIndex({ "relatedIpo.id": 1, status: 1 }, { name: "web_story_related_ipo_status" }),
      db.collection(AUDIT_COLLECTION).createIndex({ storyId: 1, at: -1 }, { name: "web_story_audit_story_at" }),
    ]);
  })().catch((error) => { globalThis.__webStoryIndexes = undefined; throw error; });
  await globalThis.__webStoryIndexes;
  return col;
}
async function iposCollection(): Promise<IpoCol> { return (await connectToDatabase()).collection("ipos"); }
async function newsCollection(): Promise<NewsCol> { return (await connectToDatabase()).collection("market_news"); }
async function auditCollection(): Promise<AuditSink> { return (await connectToDatabase()).collection<AuditEntry>(AUDIT_COLLECTION); }

/** Tests pass `col` without `audit`: then nothing is logged (no database is touched). */
const auditOf = async (deps: StoreDeps) => (deps.audit !== undefined ? deps.audit : deps.col ? null : auditCollection());
/** Best-effort audit entry: never throws (a failure is logged, sanitized, by recordAudit). */
async function log(deps: StoreDeps, storyId: ObjectId | null, action: AuditAction, details?: AuditEntry["details"]) {
  await recordAudit(() => auditOf(deps), { storyId, action, sessionRef: deps.actor ?? null, at: deps.now, details });
}

const objectId = (id: string, what = "Story") => {
  if (!/^[a-f0-9]{24}$/.test(id)) throw new StoryError(`${what} not found.`, 404);
  return new ObjectId(id);
};
export const revalidateStories = () => revalidateTag(STORIES_CACHE_TAG, { expire: 0 });
const duplicateKey = (error: unknown) => error instanceof MongoServerError && error.code === 11000;
async function freeSlug(col: Col, base: string) {
  const clean = base.slice(0, 74).replace(/-+$/, "");
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const taken = new Set((await col.find({ slug: { $regex: `^${escaped}(?:-\\d+)?$` } }, { projection: { slug: 1 } }).toArray()).map((d) => d.slug));
  return uniqueSlug(clean, taken);
}

/* ------------------------------ Admin (uncached) ------------------------------ */

export async function adminListStories(col?: Col, opts: { filter?: string | null; q?: string | null; page?: number | string | null } = {}) {
  const c = col ?? await readCollection();
  const docs = await c.find({}, { projection: { "published.html": 0 } }).sort({ updatedAt: -1 }).limit(2000).toArray();
  const rows = docs.map((d) => summaryOf(d as WebStoryDocument & { _id: ObjectId }));
  return { counts: storyCounts(rows), ...filterStories(rows, opts) };
}

export async function adminGetStory(id: string, col?: Col) {
  const c = col ?? await readCollection();
  const doc = await c.findOne({ _id: objectId(id) }, { projection: { "published.html": 0 } });
  if (!doc) throw new StoryError("Story not found.", 404);
  const summary = summaryOf(doc as WebStoryDocument & { _id: ObjectId });
  const base = { ...summary, posterUrl: doc.published?.posterUrl ?? null, approval: doc.approval ? { ...doc.approval, at: doc.approval.at.toISOString() } : null };
  if (summary.storyType !== "IPO_AUTO") {
    return { ...base, content: doc.content!, publishedContent: doc.published?.content ?? null, relatedIpo: doc.relatedIpo ? { id: String(doc.relatedIpo.id), slug: doc.relatedIpo.slug, name: doc.relatedIpo.name } : null };
  }
  // Default slide text (from the verified data) shown as placeholders: an empty field means "use the default".
  const defaults = defaultSlides(templateInput(doc.input!, { publishedAt: doc.publishedAt, updatedAt: doc.updatedAt }));
  return { ...base, input: doc.input!, publishedInput: doc.published?.input ?? null, slideIds: SLIDE_IDS, defaults };
}

/** New draft from a verified IPO record (values copied as they are; nothing is guessed). */
export async function createStoryFromIpo(ipoId: string, deps: StoreDeps = {}) {
  const col = deps.col ?? await writeCollection();
  const ipos = deps.ipos ?? await iposCollection();
  const ipo = await ipos.findOne({ _id: objectId(ipoId, "IPO") });
  if (!ipo) throw new StoryError("IPO not found.", 404);
  const input = storyInputFromIpo(ipo);
  if (isFictionalSlug(input.slug)) throw new StoryError("This slug is reserved for test stories.", 422);
  input.slug = await freeSlug(col, input.slug);
  const now = deps.now ?? new Date();
  const doc: WebStoryDocument = { storyType: "IPO_AUTO", slug: input.slug, ipoId: ipo._id as ObjectId, ipoSlug: String(ipo.slug), status: "draft", input, published: null, publishedAt: null, lastPublishedAt: null, lastValidation: null, createdAt: now, updatedAt: now, createdBy: deps.actor ?? null, updatedBy: deps.actor ?? null, publishedBy: null };
  try {
    const { insertedId } = await col.insertOne(doc);
    await log(deps, insertedId, "created", { storyType: "IPO_AUTO", slug: input.slug });
    return insertedId.toHexString();
  } catch (error) {
    if (duplicateKey(error)) throw new StoryError("Another story already uses this slug.", 409);
    throw error;
  }
}

/** New Manual Image or News draft: no IPO record, article or slide text needed. */
export async function createContentStory(type: Exclude<StoryType, "IPO_AUTO">, fields: { title?: unknown; category?: unknown }, deps: StoreDeps = {}) {
  const title = typeof fields.title === "string" ? fields.title.trim() : "";
  const category = typeof fields.category === "string" ? fields.category : "";
  if (title.length < 5 || title.length > 90) throw new StoryError(type === "NEWS" ? "Enter a headline (5–90 characters)." : "Enter a story title (5–90 characters).", 422);
  const categories: readonly string[] = type === "NEWS" ? NEWS_CATEGORIES : MANUAL_CATEGORIES;
  if (!categories.includes(category)) throw new StoryError("Choose a category.", 422);
  const col = deps.col ?? await writeCollection();
  const slug = await freeSlug(col, slugify(title));
  if (isFictionalSlug(slug)) throw new StoryError("This slug is reserved for test stories.", 422);
  const now = deps.now ?? new Date();
  const content = type === "NEWS" ? emptyNewsContent(title, category) : emptyManualContent(title, category);
  const doc: WebStoryDocument = { storyType: type, slug, ipoId: null, ipoSlug: null, status: "draft", content, published: null, publishedAt: null, lastPublishedAt: null, lastValidation: null, createdAt: now, updatedAt: now, createdBy: deps.actor ?? null, updatedBy: deps.actor ?? null, publishedBy: null, sourceName: null, sourceUrl: null, relatedIpo: null, relatedNewsSlug: null };
  try {
    const { insertedId } = await col.insertOne(doc);
    await log(deps, insertedId, "created", { storyType: type, slug });
    return insertedId.toHexString();
  } catch (error) {
    if (duplicateKey(error)) throw new StoryError("Another story already uses this slug.", 409);
    throw error;
  }
}

/** Save Draft: updates the working copy only. A published story stays exactly as published. */
export async function saveStoryDraft(id: string, patch: Record<string, unknown>, deps: StoreDeps = {}) {
  const col = deps.col ?? await writeCollection();
  const doc = await col.findOne({ _id: objectId(id) });
  if (!doc) throw new StoryError("Story not found.", 404);
  const type = storyTypeOf(doc);
  const now = deps.now ?? new Date();
  const set: Partial<WebStoryDocument> = { updatedAt: now, updatedBy: deps.actor ?? null };
  let before: string[] = [], after: string[] = [];
  if (type === "IPO_AUTO") {
    const input = applyEdit(doc, patch);
    Object.assign(set, { input, slug: input.slug });
  } else {
    if (!patch || typeof patch !== "object") throw new StoryError("Invalid story fields.");
    const slug = checkSlugChange(doc.slug, patch.slug, Boolean(doc.publishedAt));
    const content = applyContentEdit(type, patch.content);
    before = storyView(doc).imageIds;
    after = storyView({ storyType: type, content }).imageIds;
    Object.assign(set, { slug, content });
    if (type === "NEWS") {
      const n = content as NewsContent;
      let relatedIpo: WebStoryDocument["relatedIpo"] = null;
      if (n.relatedIpoId) {
        const ipos = deps.ipos ?? await iposCollection();
        const ipo = await ipos.findOne({ _id: objectId(n.relatedIpoId, "Related IPO") }, { projection: { slug: 1, name: 1 } });
        if (!ipo) throw new StoryError("The selected related IPO was not found.", 422);
        relatedIpo = { id: ipo._id as ObjectId, slug: String(ipo.slug), name: String(ipo.name ?? "").trim() };
      }
      Object.assign(set, { sourceName: n.sourceName || null, sourceUrl: n.sourceUrl || null, relatedIpo, relatedNewsSlug: marketNewsSlug(n.relatedNewsUrl) });
    }
  }
  try {
    await col.updateOne({ _id: doc._id }, { $set: set });
  } catch (error) {
    if (duplicateKey(error)) throw new StoryError("Another story already uses this slug.", 409);
    throw error;
  }
  await log(deps, doc._id, "edited", { storyType: type });
  const change = imageChanges(before, after);
  if (change.replaced) await log(deps, doc._id, "image_replaced", { count: change.replaced, removed: change.removed, added: change.added });
  else if (change.removed.length) await log(deps, doc._id, "image_removed", { count: change.removed.length, removed: change.removed });
}

/** Records a verified upload against its story (the image becomes part of the story when the draft is saved). */
export async function logImageUpload(storyId: string | null, publicId: string, deps: StoreDeps = {}) {
  await log(deps, storyId && /^[a-f0-9]{24}$/.test(storyId) ? new ObjectId(storyId) : null, "image_uploaded", { publicId });
}

const titleOf = (doc: WebStoryDocument, usePublished: boolean) => {
  const type = storyTypeOf(doc);
  if (type === "IPO_AUTO") {
    const input = usePublished ? doc.published?.input ?? doc.input! : doc.input!;
    return { title: storyTitle(input), description: input.seo_description ?? "" };
  }
  const content = usePublished ? doc.published?.content ?? doc.content! : doc.content!;
  return type === "MANUAL_IMAGE"
    ? { title: manualTitle(content as ManualContent), description: (content as ManualContent).seoDescription || (content as ManualContent).description || "" }
    : { title: newsTitle(content as NewsContent), description: newsDescription(content as NewsContent) };
};

/** Quality report for the working copy (shown to the editor before Publish; enforced again by Publish). */
export async function storyQuality(id: string, deps: StoreDeps & { checkSourceUrl?: PublishDeps["checkSourceUrl"] } = {}): Promise<QualityReport> {
  const col = deps.col ?? await readCollection();
  const doc = await col.findOne({ _id: objectId(id) });
  if (!doc) throw new StoryError("Story not found.", 404);
  return qualityFor(doc, col, deps);
}

async function qualityFor(doc: WebStoryDocument & { _id: ObjectId }, col: Col, deps: StoreDeps & { checkSourceUrl?: PublishDeps["checkSourceUrl"] }) {
  const type = storyTypeOf(doc);
  const published = await col.find({ status: "published", published: { $ne: null } }, { projection: { "published.html": 0 } }).limit(2000).toArray();
  const others = published.filter((o) => String(o._id) !== String(doc._id)).map((o) => ({ slug: o.slug, ...titleOf(o, true) }));
  const ctx: QualityContext = { slug: doc.slug, others, fictional: isFictionalSlug(doc.slug) };
  if (type === "IPO_AUTO" && doc.ipoId && (deps.ipos || !deps.col)) {
    const ipos = deps.ipos ?? await iposCollection();
    ctx.ipoRecord = await ipos.findOne({ _id: doc.ipoId });
  }
  if (type === "NEWS") {
    const n = doc.content as NewsContent;
    const newsSlug = marketNewsSlug(n.relatedNewsUrl);
    if (newsSlug && (deps.news || !deps.col)) {
      const news = deps.news ?? await newsCollection();
      ctx.relatedNewsPublished = Boolean(await news.findOne({ slug: newsSlug, status: "published" }, { projection: { _id: 1 } }));
    }
    if (n.relatedIpoId && (deps.ipos || !deps.col)) {
      const ipos = deps.ipos ?? await iposCollection();
      ctx.relatedIpoExists = Boolean(await ipos.findOne({ _id: objectId(n.relatedIpoId, "Related IPO") }, { projection: { _id: 1 } }));
    }
    if (n.sourceUrl && deps.checkSourceUrl) ctx.sourceReachable = await deps.checkSourceUrl(n.sourceUrl);
  }
  return qualityReport(type, { input: doc.input, content: doc.content }, ctx);
}

/**
 * Publish: quality gate (errors block; every warning acknowledged; editorial approval; News: source verified),
 * then every technical check. Only a passing result becomes public. The first publish date is kept.
 */
export async function publishStory(id: string, publishDeps: PublishDeps, col?: Col, opts: Omit<StoreDeps, "col"> & { approval?: PublishApproval } = {}) {
  const c = col ?? await writeCollection();
  const deps: StoreDeps = { ...opts, col };
  const doc = await c.findOne({ _id: objectId(id) });
  if (!doc) throw new StoryError("Story not found.", 404);
  const type = storyTypeOf(doc);
  const approval = opts.approval ?? { editorial: false, sourceVerified: false, acknowledgedWarnings: [] };
  const report = await qualityFor(doc, c, { ...deps, checkSourceUrl: publishDeps.checkSourceUrl });
  const blocked = async (message: string, issues: string[]) => {
    await c.updateOne({ _id: doc._id }, { $set: { lastValidation: { ok: false, at: publishDeps.now(), errors: issues } } });
    await log(deps, doc._id, "publish_blocked", { reasons: issues.slice(0, 20) });
    throw Object.assign(new StoryError(message, 422, issues), { report });
  };
  if (!report.ok) await blocked("The story did not pass the quality checks. Nothing was published.", report.errors.map((e) => e.message));
  const notApproved = approvalProblems(type, report, approval);
  if (notApproved.length) throw Object.assign(new StoryError("Editorial approval is incomplete. Nothing was published.", 422, notApproved), { report });

  const result = type === "IPO_AUTO"
    ? await runPublishPipeline(doc.input!, doc.publishedAt, publishDeps)
    : await runContentPublishPipeline({ type, slug: doc.slug, content: doc.content!, relatedIpo: doc.relatedIpo ?? null }, doc.publishedAt, publishDeps);
  if (!result.ok) await blocked("The story did not pass the publishing checks. Nothing was published.", result.errors);
  if (!result.ok) return { warnings: [] }; // unreachable (blocked throws); narrows the type
  const view = storyView(doc);
  await c.updateOne({ _id: doc._id }, { $set: {
    status: "published",
    published: { html: result.html, posterUrl: result.posterUrl, posterPublicId: result.posterPublicId, validatedAt: result.at, title: view.title, category: view.category, ...(type === "IPO_AUTO" ? { input: doc.input } : { content: doc.content }) },
    publishedAt: doc.publishedAt ?? result.at, lastPublishedAt: result.at, updatedAt: result.at, publishedBy: opts.actor ?? null,
    approval: { at: result.at, sessionRef: opts.actor ?? null, acknowledgedWarnings: report.warnings.map((w) => w.code), sourceVerified: approval.sourceVerified },
    lastValidation: { ok: true, at: result.at, errors: result.warnings },
  } });
  await log(deps, doc._id, "published", { storyType: type, slug: doc.slug, acknowledgedWarnings: report.warnings.map((w) => w.code) });
  if (!col) revalidateStories();
  return { warnings: result.warnings, report };
}

/** Unpublish: removed from public pages, cards, viewer and sitemap at once. The working copy stays. */
export async function unpublishStory(id: string, deps: StoreDeps = {}) {
  const col = deps.col ?? await writeCollection();
  const _id = objectId(id);
  const res = await col.updateOne({ _id, status: "published" }, { $set: { status: "draft", published: null, updatedAt: deps.now ?? new Date(), updatedBy: deps.actor ?? null } });
  if (!res.matchedCount) throw new StoryError("Only a published story can be unpublished.", 409);
  await log(deps, _id, "unpublished");
  if (!deps.col) revalidateStories();
}

/**
 * Delete Draft: only drafts that were never published (a story that was public keeps its record; unpublish hides it).
 * Uploaded images stay in Cloudinary (never deleted here).
 */
export async function deleteDraftStory(id: string, col?: Col, deps: Omit<StoreDeps, "col"> = {}) {
  const c = col ?? await writeCollection();
  const _id = objectId(id);
  const res = await c.deleteOne({ _id, status: "draft", published: null, publishedAt: null });
  if (!res.deletedCount) throw new StoryError("Only a draft that was never published can be deleted. Published or unpublished stories are kept.", 409);
  await log({ ...deps, col }, _id, "deleted");
}

/** Duplicate: a new draft with the same content and a free slug; never published. */
export async function duplicateStory(id: string, deps: StoreDeps = {}) {
  const col = deps.col ?? await writeCollection();
  const doc = await col.findOne({ _id: objectId(id) });
  if (!doc) throw new StoryError("Story not found.", 404);
  const type = storyTypeOf(doc);
  const slug = await freeSlug(col, `${doc.slug}-copy`);
  const now = deps.now ?? new Date();
  const copy: WebStoryDocument = {
    storyType: type, slug, ipoId: doc.ipoId, ipoSlug: doc.ipoSlug, status: "draft",
    ...(type === "IPO_AUTO" ? { input: { ...doc.input!, slug } } : { content: doc.content, sourceName: doc.sourceName ?? null, sourceUrl: doc.sourceUrl ?? null, relatedIpo: doc.relatedIpo ?? null, relatedNewsSlug: doc.relatedNewsSlug ?? null }),
    published: null, publishedAt: null, lastPublishedAt: null, lastValidation: null, createdAt: now, updatedAt: now, createdBy: deps.actor ?? null, updatedBy: deps.actor ?? null, publishedBy: null,
  };
  const { insertedId } = await col.insertOne(copy);
  await log(deps, insertedId, "duplicated", { from: id });
  return insertedId.toHexString();
}

/** Admin preview source (working copy; never public). */
export async function adminPreviewSource(id: string, col?: Col) {
  const c = col ?? await readCollection();
  const doc = await c.findOne({ _id: objectId(id) }, { projection: { "published.html": 0, published: 0 } });
  if (!doc) throw new StoryError("Story not found.", 404);
  return { type: storyTypeOf(doc), slug: doc.slug, input: doc.input, content: doc.content, relatedIpo: doc.relatedIpo ?? null, publishedAt: doc.publishedAt, updatedAt: doc.updatedAt };
}

/* ------------------------------ Public (published only, cached) ------------------------------ */

export type PublishedStoryCard = {
  slug: string; type: StoryType; ipoId: string | null; ipoSlug: string | null; relatedNewsSlug: string | null;
  name: string; category: string; url: string; poster: string; publishedAt: string; updatedAt: string;
};

const PUBLISHED = { status: "published" as const, published: { $ne: null } };

export async function publishedStoryCards(col?: Col): Promise<PublishedStoryCard[]> {
  const c = col ?? await readCollection();
  const docs = await c.find(PUBLISHED, { projection: { slug: 1, storyType: 1, ipoId: 1, ipoSlug: 1, relatedIpo: 1, relatedNewsSlug: 1, "published.input.name": 1, "published.input.category": 1, "published.title": 1, "published.category": 1, "published.posterUrl": 1, publishedAt: 1, lastPublishedAt: 1 } })
    .sort({ lastPublishedAt: -1 }).limit(200).toArray();
  return docs.filter((d) => d.published && !isFictionalSlug(d.slug)).map((d) => {
    const type = storyTypeOf(d);
    const ipo = type === "IPO_AUTO" ? { id: d.ipoId ? String(d.ipoId) : null, slug: d.ipoSlug ?? null } : { id: d.relatedIpo ? String(d.relatedIpo.id) : null, slug: d.relatedIpo?.slug ?? null };
    return {
      slug: d.slug, type, ipoId: ipo.id, ipoSlug: ipo.slug, relatedNewsSlug: type === "NEWS" ? d.relatedNewsSlug ?? null : null,
      name: type === "IPO_AUTO" ? d.published!.input?.name ?? d.published!.title ?? "" : d.published!.title ?? "",
      category: type === "IPO_AUTO" ? d.published!.input?.category ?? d.published!.category ?? "" : d.published!.category ?? "",
      url: `/web-stories/${d.slug}`, poster: d.published!.posterUrl,
      publishedAt: (d.publishedAt ?? d.lastPublishedAt ?? new Date(0)).toISOString(), updatedAt: (d.lastPublishedAt ?? d.publishedAt ?? new Date(0)).toISOString(),
    };
  });
}

export const cachedPublishedStoryCards = unstable_cache(() => publishedStoryCards(), ["web-stories", "cards", "v2"], { tags: [STORIES_CACHE_TAG], revalidate: 600 });

/** Validated HTML of a published story, or null (drafts, unpublished, unknown and test slugs). */
export async function publishedStoryHtml(slug: string, col?: Col) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80 || isFictionalSlug(slug)) return null;
  const c = col ?? await readCollection();
  const doc = await c.findOne({ slug, ...PUBLISHED }, { projection: { "published.html": 1 } });
  return doc?.published?.html ?? null;
}
