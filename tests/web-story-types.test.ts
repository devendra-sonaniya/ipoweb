import { test } from "node:test";
import assert from "node:assert/strict";
import { MongoServerError, ObjectId } from "mongodb";

/*
 * Web Story types (IPO_AUTO / MANUAL_IMAGE / NEWS), quality gate, audit log, dashboard filters and public lists.
 * Database: in-memory test doubles only (no MongoDB connection is made). Cloudinary: never called.
 * AMP: the official validator (amphtml-validator) checks the generated Manual and News HTML.
 */
process.env.ADMIN_SESSION_SECRET ??= "web-story-types-test-secret-0123456789abcdef";

import { imageChanges, recordAudit, sessionRef, type AuditEntry } from "@/lib/webStoryStore/audit";
import { filterStories, summaryOf } from "@/lib/webStoryStore/logic";
import { approvalProblems, manualQuality, newsQuality, ipoQuality, type QualityContext } from "@/lib/webStoryStore/quality";
import { assessImage, imageVariant, isStoredStoryImage, manualProblems, marketNewsSlug, newsProblems, posterFromImage, storyTypeOf, type ManualContent, type NewsContent, type StoryImage } from "@/lib/webStoryStore/storyTypes";
import { contentStoryHtml, type PublishDeps } from "@/lib/webStoryStore/publish";
import { newsPages } from "@/lib/webStoryStore/templates";
import type { StorySummary, WebStoryDocument } from "@/lib/webStoryStore/model";
import { publishedWebStories, webStoriesForIpo, webStoriesForIpoSlugs, webStoriesForNewsArticle, webStoryForIpo } from "@/lib/webStories";
import { storyInputFromIpo } from "@/lib/webStoryStore/fromIpo";

/* ---------- in-memory collection (same behaviour as tests/web-story-store.test.ts) ---------- */
type Doc = Record<string, unknown> & { _id: ObjectId };
const get = (doc: Record<string, unknown>, path: string) => path.split(".").reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined), doc);
const same = (a: unknown, b: unknown) => (a instanceof ObjectId || b instanceof ObjectId ? String(a) === String(b) : a === b);
function matches(doc: Record<string, unknown>, filter: Record<string, unknown>) {
  return Object.entries(filter).every(([path, cond]) => {
    const v = get(doc, path);
    if (cond && typeof cond === "object" && !(cond instanceof ObjectId) && !(cond instanceof Date)) {
      const c = cond as Record<string, unknown>;
      if ("$ne" in c) return !same(v ?? null, c.$ne);
      if ("$regex" in c) return typeof v === "string" && new RegExp(String(c.$regex)).test(v);
    }
    return same(v ?? null, cond ?? null);
  });
}
function clone<T>(v: T): T {
  if (v instanceof ObjectId) return new ObjectId(v.toHexString()) as T;
  if (v instanceof Date) return new Date(v.getTime()) as T;
  if (Array.isArray(v)) return v.map(clone) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) as T;
  return v;
}
function fakeCollection(seed: Doc[] = []) {
  const docs: Doc[] = clone(seed);
  const cursor = (rows: Doc[]) => ({ sort: () => cursor(rows), limit: (n: number) => cursor(rows.slice(0, n)), toArray: async () => clone(rows) });
  return {
    docs,
    createIndex: async () => { throw new Error("index creation must not happen in tests"); },
    insertOne: async (doc: Record<string, unknown>) => {
      if (docs.some((d) => d.slug === doc.slug)) throw Object.assign(new MongoServerError({ message: "duplicate key" }), { code: 11000 });
      const _id = new ObjectId();
      docs.push({ ...clone(doc), _id });
      return { insertedId: _id };
    },
    findOne: async (filter: Record<string, unknown>) => clone(docs.find((d) => matches(d, filter)) ?? null),
    find: (filter: Record<string, unknown> = {}) => cursor(docs.filter((d) => matches(d, filter))),
    updateOne: async (filter: Record<string, unknown>, update: { $set: Record<string, unknown> }) => {
      const doc = docs.find((d) => matches(d, filter));
      if (doc) Object.assign(doc, clone(update.$set));
      return { matchedCount: doc ? 1 : 0 };
    },
    deleteOne: async (filter: Record<string, unknown>) => {
      const i = docs.findIndex((d) => matches(d, filter));
      if (i >= 0) docs.splice(i, 1);
      return { deletedCount: i >= 0 ? 1 : 0 };
    },
  };
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const asCol = (c: ReturnType<typeof fakeCollection>) => c as any;
const auditSink = () => { const entries: AuditEntry[] = []; return { entries, insertOne: async (e: AuditEntry) => { entries.push(e); } }; };

/* ---------- fixtures ---------- */
const CLOUD = "https://res.cloudinary.com/kmrozctf/image/upload/v1735600000";
const img = (folder: "manual" | "news", id: string, width = 1080, height = 1920, fit: StoryImage["fit"] = "cover", alt: string | null = null): StoryImage =>
  ({ url: `${CLOUD}/ipoweb/web-stories/${folder}/${id}.jpg`, publicId: `ipoweb/web-stories/${folder}/${id}`, width, height, fit, alt });
const ctx = (over: Partial<QualityContext> = {}): QualityContext => ({ slug: "story", others: [], ...over });
const APPROVE = { editorial: true, sourceVerified: true, acknowledgedWarnings: [] as string[] };
const SESSION = { sid: "QmFzZTY0U2Vzc2lvbklkMTIz" };

/** Publish steps without Cloudinary or network: real AMP validator, real fonts/layout for News text. */
async function realDeps(now = new Date("2026-12-30T10:00:00Z")): Promise<PublishDeps> {
  const amp = (await import("amphtml-validator")).default;
  const validator = await amp.getInstance();
  const fonts = await import("@/scripts/web-stories/fonts.mjs");
  const { checkPagesLayout } = await import("@/scripts/web-stories/layout-check.mjs");
  return {
    layoutProblems: async () => [], uncovered: fonts.uncoveredCharacters,
    renderPoster: async () => { throw new Error("Manual/News stories do not render posters"); },
    uploadPoster: async () => { throw new Error("Manual/News stories do not upload posters"); },
    destroyPoster: async () => { throw new Error("nothing may be deleted"); },
    validateAmp: async (html) => {
      const r = validator.validateString(html);
      const fmt = (e: { line: number; col: number; message: string }) => `line ${e.line}:${e.col} ${e.message}`;
      return { errors: r.errors.filter((e) => e.severity === "ERROR").map(fmt), warnings: r.errors.filter((e) => e.severity !== "ERROR").map(fmt) };
    },
    now: () => now,
    layoutPageProblems: async (pages) => (await checkPagesLayout(pages)).filter((r) => !r.ok).map((r) => `${r.page} ${r.viewport} ${r.used}/${r.available}`),
    checkSourceUrl: async () => null,
  };
}

/* ====================================== types & compatibility ====================================== */

test("existing records without storyType are IPO_AUTO (no migration); the legacy published story keeps working", async () => {
  assert.equal(storyTypeOf({}), "IPO_AUTO");
  assert.equal(storyTypeOf({ storyType: "NEWS" }), "NEWS");
  assert.equal(storyTypeOf({ storyType: "bogus" }), "IPO_AUTO");
  const repo = await import("@/lib/webStoryStore/repository");
  const ipo = { _id: new ObjectId("6b2691918cf34de7886c3dfa"), name: "Legacy Defence Limited", slug: "legacy-defence-limited", type: "MAINBOARD", priceBand: "₹100 – ₹110", lotSize: "100", openDate: "2026-12-20", closeDate: "2026-12-24" };
  const input = storyInputFromIpo(ipo);
  const at = new Date("2026-12-30T16:16:30.834Z");
  // Exactly the shape written before story types existed (no storyType, createdBy, approval …).
  const legacy = { _id: new ObjectId(), slug: input.slug, ipoId: ipo._id, ipoSlug: ipo.slug, status: "published", input, published: { html: "<html>legacy</html>", posterUrl: `${CLOUD}/ipoweb/web-stories/posters/legacy-1.jpg`, posterPublicId: "ipoweb/web-stories/posters/legacy-1", input, validatedAt: at }, publishedAt: at, lastPublishedAt: at, lastValidation: { ok: true, at, errors: [] }, createdAt: at, updatedAt: at };
  const col = fakeCollection([legacy as unknown as Doc]);
  const cards = await repo.publishedStoryCards(asCol(col));
  assert.deepEqual(cards.map((c) => [c.type, c.name, c.category, c.ipoId, c.ipoSlug]), [["IPO_AUTO", "Legacy Defence Limited", "MAINBOARD", "6b2691918cf34de7886c3dfa", "legacy-defence-limited"]]);
  assert.equal(await repo.publishedStoryHtml(input.slug, asCol(col)), "<html>legacy</html>", "stored HTML is served unchanged");
  const row = summaryOf(legacy as unknown as WebStoryDocument & { _id: ObjectId });
  assert.deepEqual([row.storyType, row.name, row.status, row.hasUnpublishedChanges, row.slideCount], ["IPO_AUTO", "Legacy Defence Limited", "published", false, 6]);
  assert.equal(webStoryForIpo("6b2691918cf34de7886c3dfa", publishedWebStories(cards))?.slug, input.slug);
  assert.deepEqual(col.docs[0], clone(legacy as unknown as Doc), "reading never rewrites the record");
});

/* ====================================== MANUAL_IMAGE ====================================== */

const manual = (slides: StoryImage[], over: Partial<ManualContent> = {}): ManualContent => ({ title: "How an IPO allotment works", category: "IPO Explainer", description: "Step-by-step visual guide to IPO allotment in India.", destinationUrl: null, destinationLabel: null, coverIndex: 0, seoTitle: null, seoDescription: null, slides, ...over });

test("manual: 1 image and 20 images are valid; 0 (publish) and 21 are not; slide text is never required", () => {
  assert.deepEqual(manualProblems(manual([img("manual", "a")]), { forPublish: true }), []);
  const twenty = Array.from({ length: 20 }, (_, i) => img("manual", `p${i}`));
  assert.deepEqual(manualProblems(manual(twenty), { forPublish: true }), []);
  assert.match(manualProblems(manual([...twenty, img("manual", "x")]), { forPublish: false }).join(), /At most 20 images/);
  assert.match(manualProblems(manual([]), { forPublish: true }).join(), /Upload at least one image/);
  assert.deepEqual(manualProblems(manual([]), { forPublish: false }), [], "an empty draft can be saved");
});

test("manual: only verified IPOWEB uploads in the manual folder are accepted (foreign, wrong-folder, mismatched ids rejected)", () => {
  assert.equal(isStoredStoryImage(img("manual", "ok"), "manual"), true);
  assert.equal(isStoredStoryImage(img("news", "ok"), "manual"), false, "news folder");
  assert.equal(isStoredStoryImage({ ...img("manual", "ok"), url: "https://evil.example/ipoweb/web-stories/manual/ok.jpg" }, "manual"), false);
  assert.equal(isStoredStoryImage({ ...img("manual", "ok"), publicId: "ipoweb/web-stories/manual/other" }, "manual"), false);
  assert.equal(isStoredStoryImage({ ...img("manual", "ok"), url: `${CLOUD}/ipoweb/web-stories/manual/ok.gif` }, "manual"), false, "gif not allowed");
  assert.equal(isStoredStoryImage({ ...img("manual", "ok"), url: `${CLOUD}/ipoweb/web-stories/manual/../x.jpg` }, "manual"), false);
  assert.match(manualProblems(manual([{ ...img("manual", "a"), url: "javascript:alert(1)" }]), { forPublish: false }).join(), /not a verified IPOWEB upload/);
});

test("manual: aspect ratio and resolution → Fit/Crop advice; display versions never change the original", () => {
  assert.equal(assessImage(1080, 1920).isPortrait916, true);
  assert.match(assessImage(1600, 1200).message!, /Not 9:16.*Fit.*Crop/);
  assert.equal(assessImage(600, 900).lowResolution, true);
  const i = img("manual", "a");
  assert.equal(imageVariant(i.url, "c_fill,w_10"), `https://res.cloudinary.com/kmrozctf/image/upload/c_fill,w_10/v1735600000/ipoweb/web-stories/manual/a.jpg`);
  assert.match(posterFromImage(i), /\/upload\/c_fill,g_auto,w_960,h_1280,q_auto\/v1735600000\/ipoweb\/web-stories\/manual\/a\.jpg$/);
  const report = manualQuality(manual([img("manual", "w", 1600, 1200, "cover"), img("manual", "s", 500, 800)]), ctx());
  assert.ok(report.warnings.some((w) => w.code === "image-crop:Slide 1"), "landscape + Crop → check-the-crop warning");
  assert.ok(report.errors.some((e) => e.code === "image-low-res:Slide 2"), "too small → blocking error");
});

test("manual: AMP output passes the official AMP validator; one image per page, no slide text, Fit keeps the whole image", async () => {
  const deps = await realDeps();
  const content = manual([img("manual", "a", 1080, 1920, "cover", "Step 1: apply through ASBA"), img("manual", "b", 1600, 1200, "contain"), img("manual", "c")], { destinationUrl: "https://ipoweb.in/ipo-allotment-status", destinationLabel: "Check allotment" });
  const html = contentStoryHtml({ type: "MANUAL_IMAGE", slug: "how-ipo-allotment-works", content }, { publishedAt: null, updatedAt: new Date("2026-12-30T10:00:00Z") });
  const amp = await deps.validateAmp(html);
  assert.deepEqual(amp.errors, [], "official AMP validator: no errors");
  assert.equal((html.match(/<amp-story-page /g) || []).length, 3);
  assert.doesNotMatch(html, /<h1|<h2|class="layer"/, "no slide text layers");
  assert.match(html, /class="fit-contain" src="[^"]*c_limit,w_1080,h_1920/, "Fit: whole image, not cropped");
  assert.match(html, /alt="Step 1: apply through ASBA"/);
  assert.match(html, /alt="How an IPO allotment works \(slide 2 of 3\)"/, "default alt text");
  assert.match(html, /<link rel="canonical" href="https:\/\/ipoweb\.in\/web-stories\/how-ipo-allotment-works">/);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  assert.match(html, /"@type":"Article"/, "Manual stories use Article structured data");
  assert.match(html, /amp-story-page-outlink[^>]*><a href="https:\/\/ipoweb\.in\/ipo-allotment-status">Check allotment/);
  const preview = contentStoryHtml({ type: "MANUAL_IMAGE", slug: "x", content }, { publishedAt: null, updatedAt: new Date() }, true);
  assert.match(preview, /<meta name="robots" content="noindex, nofollow">/, "preview is noindex");
});

test("manual workflow (in-memory): create without IPO → upload/reorder/remove → quality gate → approval → publish → card", async () => {
  const repo = await import("@/lib/webStoryStore/repository");
  const col = fakeCollection();
  const audit = auditSink();
  const actor = sessionRef(SESSION);
  const deps = { col: asCol(col), audit, actor };
  await assert.rejects(repo.createContentStory("MANUAL_IMAGE", { title: "x", category: "IPO Explainer" }, deps), /story title/);
  await assert.rejects(repo.createContentStory("MANUAL_IMAGE", { title: "Valid title", category: "Breaking IPO News" }, deps), /category/);
  const id = await repo.createContentStory("MANUAL_IMAGE", { title: "How an IPO allotment works", category: "IPO Explainer" }, deps);
  const doc0 = col.docs[0] as unknown as WebStoryDocument;
  assert.deepEqual([doc0.storyType, doc0.ipoId, doc0.slug, doc0.status, doc0.createdBy], ["MANUAL_IMAGE", null, "how-an-ipo-allotment-works", "draft", actor]);

  const a = img("manual", "a", 1080, 1920, "cover", null), b = img("manual", "b", 1080, 1920, "cover", "Wait"), c = img("manual", "c", 1080, 1920, "cover", "Check");
  await repo.saveStoryDraft(id, { content: manual([a, b, c]) }, deps);
  await repo.saveStoryDraft(id, { content: manual([c, a, b], { coverIndex: 1 }) }, deps); // reorder
  assert.deepEqual((col.docs[0].content as ManualContent).slides.map((s) => s.publicId.split("/").pop()), ["c", "a", "b"]);
  await repo.saveStoryDraft(id, { content: manual([c, a]) }, deps); // remove b
  await repo.saveStoryDraft(id, { content: manual([img("manual", "c2", 1080, 1920, "cover", "Check"), a]) }, deps); // replace c
  await assert.rejects(repo.saveStoryDraft(id, { content: manual(Array.from({ length: 21 }, (_, i) => img("manual", `p${i}`))) }, deps), (e: unknown) => /At most 20/.test((e as { issues: string[] }).issues.join()));

  const publishDeps = await realDeps();
  await assert.rejects(repo.publishStory(id, publishDeps, asCol(col), { audit, actor }), /Editorial approval is incomplete/, "no approval → nothing published");
  assert.equal(await repo.publishedStoryHtml("how-an-ipo-allotment-works", asCol(col)), null);
  const report = await repo.storyQuality(id, { col: asCol(col) });
  assert.deepEqual(report.errors, []);
  assert.ok(report.warnings.some((w) => w.code === "alt-missing"), "image without description → warning");
  await assert.rejects(repo.publishStory(id, publishDeps, asCol(col), { audit, actor, approval: { ...APPROVE, acknowledgedWarnings: [] } }), (e: unknown) => /Acknowledge each warning/.test((e as { issues: string[] }).issues.join()), "unacknowledged warning blocks");
  await repo.publishStory(id, publishDeps, asCol(col), { audit, actor, approval: { ...APPROVE, acknowledgedWarnings: report.warnings.map((w) => w.code) } });
  const html = await repo.publishedStoryHtml("how-an-ipo-allotment-works", asCol(col));
  assert.match(html!, /c2\.jpg/);
  const cards = publishedWebStories(await repo.publishedStoryCards(asCol(col)));
  assert.deepEqual(cards.map((x) => [x.type, x.name, x.category, x.ipoId]), [["MANUAL_IMAGE", "How an IPO allotment works", "IPO Explainer", null]]);
  assert.match(cards[0].poster, /c_fill,g_auto,w_960,h_1280/, "poster from the cover image");
  const pub = col.docs[0] as unknown as WebStoryDocument;
  assert.deepEqual([pub.publishedBy, pub.approval?.sessionRef], [actor, actor]);

  await assert.rejects(repo.deleteDraftStory(id, asCol(col), { audit, actor }), /never published/, "published story cannot be deleted");
  await repo.unpublishStory(id, { col: asCol(col), audit, actor });
  await assert.rejects(repo.deleteDraftStory(id, asCol(col), { audit, actor }), /never published/, "a once-published story is kept after unpublishing");
  assert.deepEqual(await repo.publishedStoryCards(asCol(col)), []);

  assert.deepEqual(audit.entries.map((e) => e.action), ["created", "edited", "edited", "edited", "image_removed", "edited", "image_replaced", "published", "unpublished"]);
  assert.ok(audit.entries.every((e) => e.sessionRef === actor && e.at instanceof Date));
  assert.ok(!JSON.stringify(audit.entries).includes(SESSION.sid), "raw session id is never stored");
});

/* ====================================== NEWS ====================================== */

const news = (over: Partial<NewsContent> = {}): NewsContent => ({
  headline: "SEBI tightens SME IPO disclosure rules", category: "Regulatory News",
  summary: "SEBI's board approved stricter disclosure requirements for SME IPOs, according to the regulator's press release.",
  sourceName: "SEBI", sourceUrl: "https://www.sebi.gov.in/media-and-notifications/press-releases.html", relatedNewsUrl: null, publicationDate: "2026-12-18",
  cover: img("news", "cover", 1200, 800, "contain", "SEBI headquarters"), seoTitle: null, seoDescription: null, relatedIpoId: null,
  slides: [{ heading: "What changes", text: "SME issuers must publish more detailed financial disclosures before opening their IPO.", image: null }, { heading: "When it applies", text: "The regulator said the rules apply to offer documents filed after the notification date.", image: null }],
  ...over,
});

test("news: headline, source, source URL, date and cover are required; invalid URLs rejected; no IPO needed", () => {
  assert.deepEqual(newsProblems(news(), { forPublish: true }), []);
  assert.match(newsProblems(news({ sourceName: "" }), { forPublish: true }).join(), /News source is required/);
  assert.match(newsProblems(news({ sourceUrl: "" }), { forPublish: true }).join(), /Source URL is required/);
  assert.match(newsProblems(news({ sourceUrl: "http://insecure.example/x" }), { forPublish: false }).join(), /full https:\/\/ link/);
  assert.match(newsProblems(news({ sourceUrl: "javascript:alert(1)" }), { forPublish: false }).join(), /full https:\/\/ link/);
  assert.match(newsProblems(news({ publicationDate: "" }), { forPublish: true }).join(), /Publication date is required/);
  assert.match(newsProblems(news({ publicationDate: "2026-02-30" }), { forPublish: false }).join(), /valid date/);
  assert.match(newsProblems(news({ cover: null }), { forPublish: true }).join(), /cover image is required/);
  assert.match(newsProblems(news({ relatedNewsUrl: "https://other.site/market-news/x" }), { forPublish: false }).join(), /Related Market News URL/);
  assert.equal(marketNewsSlug("https://ipoweb.in/market-news/sebi-sme-rules"), "sebi-sme-rules");
  assert.equal(news().relatedIpoId, null);
});

test("news: AMP output passes the official validator and the real-font text-fit check; source shown on cover and source slide", async () => {
  const deps = await realDeps();
  const content = news({ relatedNewsUrl: "https://ipoweb.in/market-news/sebi-sme-ipo-rules" });
  const html = contentStoryHtml({ type: "NEWS", slug: "sebi-tightens-sme-ipo-disclosure-rules", content, relatedIpo: { name: "Example Defence Limited", slug: "example-defence-limited" } }, { publishedAt: null, updatedAt: new Date("2026-12-30T10:00:00Z") });
  assert.deepEqual((await deps.validateAmp(html)).errors, [], "official AMP validator: no errors");
  assert.deepEqual(await deps.layoutPageProblems!(newsPages(content, { name: "Example Defence Limited", slug: "example-defence-limited" })), [], "text fits 360–430px phones and the desktop panel");
  assert.match(html, /Source: SEBI · 18 Dec 2026/, "attribution on the cover");
  assert.match(html, /Original source: <a href="https:\/\/www\.sebi\.gov\.in\/media-and-notifications\/press-releases\.html">SEBI<\/a>/);
  assert.match(html, /"@type":"NewsArticle"/);
  assert.match(html, /"isBasedOn":"https:\/\/www\.sebi\.gov\.in/);
  assert.match(html, /<a href="https:\/\/ipoweb\.in\/market-news\/sebi-sme-ipo-rules">Read on IPOWEB<\/a>/);
  assert.match(html, /Not investment advice\./);
});

test("news quality: missing source blocks; unsupported/guaranteed claims and unlabelled GMP block; figures need verification", () => {
  assert.ok(newsQuality(news({ sourceName: "", sourceUrl: "" }), ctx()).errors.some((e) => /source/i.test(e.message)));
  const hype = newsQuality(news({ headline: "Guaranteed listing gains! Apply now", summary: "Shocking!! GMP ₹120 signals bumper listing for this SME IPO today, say traders." }), ctx());
  const codes = hype.errors.map((e) => e.code.split(":")[0]);
  for (const c of ["guaranteed-returns", "investment-solicitation", "gmp-unlabelled"]) assert.ok(codes.includes(c), c);
  assert.ok(hype.warnings.some((w) => w.code.startsWith("clickbait")));
  assert.ok(hype.warnings.some((w) => w.code.startsWith("promotional")));
  assert.ok(newsQuality(news({ slides: [{ heading: "Size", text: "The issue raises ₹250 crore.", image: null }, { heading: "Use", text: "Funds go to working capital.", image: null }] }), ctx()).warnings.some((w) => w.code === "figures-verify"));
  assert.ok(newsQuality(news({ slides: [{ heading: "A", text: "Same text here.", image: null }, { heading: "A", text: "Same text here.", image: null }] }), ctx()).errors.some((e) => e.code.startsWith("repeated-slide")));
  assert.ok(newsQuality(news(), ctx({ relatedNewsPublished: false })).errors.some((e) => e.code === "related-news-missing"));
  assert.ok(newsQuality(news(), ctx({ sourceReachable: false })).warnings.some((w) => w.code === "source-unreachable"));
  assert.ok(newsQuality(news({ publicationDate: "2099-01-01" }), ctx()).errors.some((e) => e.code === "future-date"));
  assert.ok(newsQuality(news(), ctx({ others: [{ slug: "o", title: "SEBI tightens SME IPO disclosure rules", description: "" }] })).errors.some((e) => e.code === "duplicate-title"));
  const ok = newsQuality(news(), ctx());
  assert.deepEqual(ok.errors, []);
  assert.match(ok.note, /does not guarantee indexing, ranking or Google Discover placement/);
});

test("news workflow (in-memory): create → source + related article → source verification required → publish → linked lists", async () => {
  const repo = await import("@/lib/webStoryStore/repository");
  const col = fakeCollection();
  const newsCol = fakeCollection([{ _id: new ObjectId(), slug: "sebi-sme-ipo-rules", status: "published" } as Doc]);
  const ipoId = new ObjectId("64b7f0c2a1b2c3d4e5f60718");
  const ipos = fakeCollection([{ _id: ipoId, name: "Example Defence Limited", slug: "example-defence-limited" } as unknown as Doc]);
  const audit = auditSink();
  const deps = { col: asCol(col), news: asCol(newsCol), ipos: asCol(ipos), audit, actor: sessionRef(SESSION) };
  const id = await repo.createContentStory("NEWS", { title: "SEBI tightens SME IPO disclosure rules", category: "Regulatory News" }, deps);
  assert.equal((col.docs[0] as unknown as WebStoryDocument).ipoId, null, "no IPO dependency");
  await assert.rejects(repo.saveStoryDraft(id, { content: news({ sourceUrl: "ftp://x" }) }, deps), (e: unknown) => /https/.test((e as { issues: string[] }).issues.join()));
  await assert.rejects(repo.saveStoryDraft(id, { content: news({ relatedIpoId: "64b7f0c2a1b2c3d4e5f607ff" }) }, deps), /related IPO was not found/);
  await repo.saveStoryDraft(id, { content: news({ relatedNewsUrl: "https://ipoweb.in/market-news/sebi-sme-ipo-rules", relatedIpoId: String(ipoId) }) }, deps);
  const saved = col.docs[0] as unknown as WebStoryDocument;
  assert.deepEqual([saved.sourceName, saved.relatedNewsSlug, saved.relatedIpo?.slug], ["SEBI", "sebi-sme-ipo-rules", "example-defence-limited"]);

  const publishDeps = await realDeps();
  const report = await repo.storyQuality(id, deps);
  assert.deepEqual(report.errors, []);
  const ack = report.warnings.map((w) => w.code);
  await assert.rejects(repo.publishStory(id, publishDeps, asCol(col), { ...deps, approval: { editorial: true, sourceVerified: false, acknowledgedWarnings: ack } }), (e: unknown) => /Source verification is required/.test((e as { issues: string[] }).issues.join()));
  await repo.publishStory(id, publishDeps, asCol(col), { ...deps, approval: { editorial: true, sourceVerified: true, acknowledgedWarnings: ack } });
  const cards = publishedWebStories(await repo.publishedStoryCards(asCol(col)));
  assert.deepEqual(cards.map((c) => [c.type, c.category, c.ipoId, c.ipoSlug, c.relatedNewsSlug]), [["NEWS", "Regulatory News", String(ipoId), "example-defence-limited", "sebi-sme-ipo-rules"]]);
  assert.equal(webStoriesForNewsArticle("sebi-sme-ipo-rules", cards).length, 1, "shown on the related Market News article");
  assert.equal(webStoriesForNewsArticle("other-article", cards).length, 0, "not on unrelated articles");
  assert.equal(webStoriesForIpo(String(ipoId), cards).length, 1, "shown on the related IPO page");
  assert.equal(webStoryForIpo(String(ipoId), cards), null, "but never as that IPO's own IPO story");
  assert.equal(webStoriesForIpoSlugs(["example-defence-limited"], cards).length, 1, "Upcoming IPOs: related story");
  assert.equal((col.docs[0] as unknown as WebStoryDocument).approval?.sourceVerified, true);

  const unlinked = await repo.createContentStory("NEWS", { title: "Markets close higher on bank stocks", category: "Stock Market News" }, deps);
  await repo.saveStoryDraft(unlinked, { content: news({ headline: "Markets close higher on bank stocks", category: "Stock Market News", relatedNewsUrl: "https://ipoweb.in/market-news/not-published" }) }, deps);
  assert.ok((await repo.storyQuality(unlinked, deps)).errors.some((e) => e.code === "related-news-missing"), "link to an unpublished article blocks publishing");
});

/* ====================================== IPO_AUTO gate ====================================== */

test("IPO auto quality: compares with the IPO record as stored now; GMP marked unofficial and time-sensitive; approval required", () => {
  const ipo = { _id: new ObjectId(), name: "Anjali Labtech Limited", slug: "anjali-labtech-limited", type: "MAINBOARD", priceBand: "₹512 – ₹539", lotSize: "27", openDate: "2026-12-18", closeDate: "2026-12-22" };
  const input = { ...storyInputFromIpo(ipo), gmp: { value: 40, as_of: "2026-12-20" } };
  const same = ipoQuality(input, ctx({ ipoRecord: ipo }));
  assert.deepEqual(same.errors, []);
  assert.ok(same.warnings.some((w) => w.code === "gmp-time-sensitive" && /unofficial/.test(w.message)));
  const changed = ipoQuality(input, ctx({ ipoRecord: { ...ipo, priceBand: "₹520 – ₹545", closeDate: "2026-12-23" } }));
  assert.match(changed.warnings.find((w) => w.code === "ipo-differs")!.message, /price band, close date/);
  assert.ok(ipoQuality(input, ctx({ ipoRecord: null })).errors.some((e) => e.code === "ipo-missing"));
  assert.ok(ipoQuality({ ...input, headline: "Sure-shot listing gains, GMP ₹40" }, ctx()).errors.some((e) => e.code.startsWith("guaranteed-returns")));
  assert.deepEqual(approvalProblems("IPO_AUTO", same, { editorial: true, sourceVerified: false, acknowledgedWarnings: same.warnings.map((w) => w.code) }), []);
  assert.equal(approvalProblems("IPO_AUTO", same, { editorial: false, sourceVerified: false, acknowledgedWarnings: same.warnings.map((w) => w.code) }).length, 1);
});

/* ====================================== uploads, audit, dashboard, public ====================================== */

test("upload verification rules: real format, size, location and resolution (per story kind)", async () => {
  const { uploadProblem } = await import("@/lib/webStoryStore/cloudinary");
  const good = { format: "jpg", bytes: 400_000, width: 1080, height: 1920, secure_url: `${CLOUD}/ipoweb/web-stories/manual/a.jpg` };
  assert.equal(uploadProblem(good, "manual", "kmrozctf", 5_000_000), "");
  assert.match(uploadProblem({ ...good, format: "gif" }, "manual", "kmrozctf", 5_000_000), /Only JPG, PNG and WEBP/);
  assert.match(uploadProblem({ ...good, format: "svg" }, "news", "kmrozctf", 5_000_000), /Only JPG, PNG and WEBP/);
  assert.match(uploadProblem({ ...good, bytes: 6_000_000 }, "manual", "kmrozctf", 5_000_000), /too large \(maximum 5 MB\)/);
  assert.match(uploadProblem({ ...good, width: 600, height: 800 }, "manual", "kmrozctf", 5_000_000), /too small/);
  assert.equal(uploadProblem({ ...good, width: 1600, height: 1200 }, "news", "kmrozctf", 5_000_000), "", "landscape allowed (Fit/Crop + warning)");
  assert.match(uploadProblem({ ...good, width: 1600, height: 1200 }, "background", "kmrozctf", 5_000_000), /720×1280/, "IPO backgrounds unchanged");
  assert.match(uploadProblem({ ...good, secure_url: "https://res.cloudinary.com/other/image/upload/v1/ipoweb/web-stories/manual/a.jpg" }, "manual", "kmrozctf", 5_000_000), /location is invalid/);
});

test("audit: session reference is a one-way hash (not the session id/token); logging failures never undo the action", async () => {
  const ref = sessionRef(SESSION)!;
  assert.match(ref, /^session:[a-f0-9]{16}$/);
  assert.equal(sessionRef(SESSION), ref, "stable within a session");
  assert.notEqual(sessionRef({ sid: "another" }), ref);
  assert.ok(!ref.includes(SESSION.sid));
  assert.equal(sessionRef(null), null);
  assert.deepEqual(imageChanges(["a", "b"], ["a", "c"]), { removed: ["b"], added: ["c"], replaced: 1 });
  const errors: unknown[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => { errors.push(args); };
  try {
    await recordAudit({ insertOne: async () => { throw new Error("mongodb+srv://user:secret@host"); } }, { storyId: null, action: "edited", sessionRef: ref });
  } finally { console.error = original; }
  assert.equal(errors.length, 1);
  assert.doesNotMatch(JSON.stringify(errors), /secret|mongodb\+srv/, "no error message or connection details logged");
});

test("dashboard filters: all / type / draft / published / unpublished, search and pagination", () => {
  const row = (i: number, over: Partial<StorySummary>): StorySummary => ({ id: String(i), slug: `s-${i}`, storyType: "IPO_AUTO", ipoSlug: null, name: `Story ${i}`, category: "MAINBOARD", categoryLabel: "Mainboard IPO", status: "draft", hasUnpublishedChanges: false, wasPublished: false, coverUrl: null, slideCount: 6, publishedAt: null, lastPublishedAt: null, updatedAt: "", createdAt: "", createdBy: null, updatedBy: null, publishedBy: null, lastValidation: null, ...over });
  const rows = [
    ...Array.from({ length: 25 }, (_, i) => row(i, {})),
    row(100, { storyType: "NEWS", name: "SEBI rules", categoryLabel: "Regulatory News", status: "published", wasPublished: true }),
    row(101, { storyType: "MANUAL_IMAGE", name: "Allotment guide", categoryLabel: "IPO Explainer", status: "draft", wasPublished: true }),
  ];
  assert.equal(filterStories(rows, {}).total, 27);
  assert.deepEqual([filterStories(rows, {}).pages, filterStories(rows, { page: 2 }).stories.length], [2, 7]);
  assert.equal(filterStories(rows, { page: 99 }).page, 2, "page is clamped");
  assert.deepEqual(filterStories(rows, { filter: "NEWS" }).stories.map((r) => r.id), ["100"]);
  assert.deepEqual(filterStories(rows, { filter: "MANUAL_IMAGE" }).stories.map((r) => r.id), ["101"]);
  assert.equal(filterStories(rows, { filter: "IPO_AUTO" }).total, 25);
  assert.deepEqual(filterStories(rows, { filter: "published" }).stories.map((r) => r.id), ["100"]);
  assert.deepEqual(filterStories(rows, { filter: "unpublished" }).stories.map((r) => r.id), ["101"]);
  assert.equal(filterStories(rows, { filter: "draft" }).total, 26);
  assert.deepEqual(filterStories(rows, { q: "regulatory" }).stories.map((r) => r.id), ["100"]);
  assert.equal(filterStories(rows, { filter: "<script>" }).filter, "all");
});

test("public lists: mixed types validated; drafts/test/foreign entries dropped; manual stories never attach to an IPO", () => {
  const P = (slug: string) => `${CLOUD}/ipoweb/web-stories/posters/${slug}.jpg`;
  const base = { publishedAt: "2026-12-30T10:00:00.000Z", updatedAt: "2026-12-30T10:00:00.000Z" };
  const list = [
    { ...base, slug: "ipo-a", type: "IPO_AUTO", ipoId: "64b7f0c2a1b2c3d4e5f60718", ipoSlug: "ipo-a", name: "IPO A", category: "SME", url: "/web-stories/ipo-a", poster: P("ipo-a") },
    { ...base, slug: "guide", type: "MANUAL_IMAGE", ipoId: null, ipoSlug: null, name: "Guide", category: "IPO Explainer", url: "/web-stories/guide", poster: P("guide") },
    { ...base, slug: "news-a", type: "NEWS", ipoId: null, ipoSlug: null, relatedNewsSlug: null, name: "News A", category: "IPO News", url: "/web-stories/news-a", poster: P("news-a") },
    { ...base, slug: "bad-cat", type: "NEWS", ipoId: null, ipoSlug: null, name: "Bad", category: "Gossip", url: "/web-stories/bad-cat", poster: P("b") },
    { ...base, slug: "manual-ipo", type: "MANUAL_IMAGE", ipoId: "64b7f0c2a1b2c3d4e5f60718", ipoSlug: "ipo-a", name: "Sneaky", category: "IPO Update", url: "/web-stories/manual-ipo", poster: P("m") },
    { ...base, slug: "ipoweb-local-test-limited", type: "MANUAL_IMAGE", ipoId: null, ipoSlug: null, name: "Test", category: "IPO Update", url: "/web-stories/ipoweb-local-test-limited", poster: P("t") },
    { ...base, slug: "foreign", type: "NEWS", ipoId: null, ipoSlug: null, name: "Foreign", category: "IPO News", url: "/web-stories/foreign", poster: "https://evil.example/p.jpg" },
  ];
  assert.deepEqual(publishedWebStories(list).map((s) => s.slug).sort(), ["guide", "ipo-a", "news-a"]);
  assert.deepEqual(webStoriesForIpo("64b7f0c2a1b2c3d4e5f60718", list).map((s) => s.slug), ["ipo-a"]);
});

test("the launcher, cards and sitemap read the generic card list (no type-specific copies)", async () => {
  const { readFileSync } = await import("node:fs");
  assert.match(readFileSync("app/web-stories/sitemap.xml/route.ts", "utf8"), /publishedWebStories\(await publishedStoryCards\(\)\)/, "sitemap: published stories of every type");
  assert.match(readFileSync("app/market-news/[slug]/page.tsx", "utf8"), /webStoriesForNewsArticle\(article\.slug, await getPublishedStories\(\)\)/);
  const route = readFileSync("app/api/admin/web-stories/[id]/preview/route.ts", "utf8");
  assert.match(route, /"X-Robots-Tag": "noindex, nofollow"/);
});
