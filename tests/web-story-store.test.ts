import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MongoServerError, ObjectId } from "mongodb";

// Test-only secret in this process (no real session is created; requests without a cookie must get 401).
process.env.ADMIN_SESSION_SECRET ??= "web-story-store-test-secret-0123456789abcdef";

import { latestDatedGmp, overviewText, parseIssueSizeCr, parsePriceBand, storyInputFromIpo } from "@/lib/webStoryStore/fromIpo";
import { applyEdit, isFictionalSlug, StoryError, uniqueSlug } from "@/lib/webStoryStore/logic";
import { brandBackground, previewStoryHtml, publicStoryHtml, runPublishPipeline, type PublishDeps } from "@/lib/webStoryStore/publish";
import type { StoryInput, WebStoryDocument } from "@/lib/webStoryStore/model";

/* ---------- in-memory test double for a MongoDB collection (no database is touched) ---------- */
type Doc = Record<string, unknown> & { _id: ObjectId };
const get = (doc: Record<string, unknown>, path: string) => path.split(".").reduce<unknown>((v, k) => (v && typeof v === "object" ? (v as Record<string, unknown>)[k] : undefined), doc);
const same = (a: unknown, b: unknown) => (a instanceof ObjectId || b instanceof ObjectId ? String(a) === String(b) : a === b);
function matches(doc: Record<string, unknown>, filter: Record<string, unknown>) {
  return Object.entries(filter).every(([path, cond]) => {
    const v = get(doc, path);
    if (cond && typeof cond === "object" && !(cond instanceof ObjectId)) {
      const c = cond as Record<string, unknown>;
      if ("$ne" in c) return !same(v ?? null, c.$ne);
      if ("$regex" in c) return typeof v === "string" && new RegExp(String(c.$regex)).test(v);
      if ("$in" in c) return (c.$in as unknown[]).some((x) => same(v, x));
    }
    return same(v ?? null, cond ?? null);
  });
}
/** Deep copy that keeps ObjectId and Date instances (structuredClone would turn them into plain objects). */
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
    createIndex: async () => "ok",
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

/** A real-format IPO record (same field formats as IPOWEB's "ipos" collection). */
const anjali = () => ({
  _id: new ObjectId("64b7f0c2a1b2c3d4e5f60718"), name: "Anjali Labtech Limited", slug: "anjali-labtech-limited", type: "MAINBOARD",
  priceBand: "₹512 – ₹539", lotSize: "27", issueSize: "₹1,100.00 Cr", listingExchange: "NSE, BSE", subscription: "103.03x",
  subscriptionUpdatedAt: new Date("2026-12-28T10:21:43.687Z"), openDate: "2026-12-18", closeDate: "2026-12-22", allotmentDate: "2026-12-23",
  refundDate: "2026-12-24", listingDate: "2026-12-28", allotmentLink: "https://in.mpms.mufg.com/Initial_Offer/public-issues.html",
  gmp: "", gmpHistory: [], companyOverview: "Anjali Labtech makes laboratory equipment for hospitals and research labs across India.",
});

/* ------------------------------------ IPO → story input ------------------------------------ */

test("IPO record → story input: verified values copied exactly; nothing guessed", () => {
  const input = storyInputFromIpo(anjali());
  assert.deepEqual([input.name, input.category, input.slug, input.exchange], ["Anjali Labtech Limited", "MAINBOARD", "anjali-labtech-limited", "NSE, BSE"]);
  assert.deepEqual(input.price_band, { min: 512, max: 539 });
  assert.equal(input.lot_size, 27);
  assert.equal(input.issue_size_cr, 1100);
  assert.deepEqual(input.subscription_total, { times: 103.03, as_of: "2026-12-28T10:21:43.687Z" });
  assert.deepEqual(input.dates, { open: "2026-12-18", close: "2026-12-22", allotment: "2026-12-23", refund: "2026-12-24", listing: "2026-12-28" });
  assert.equal(input.gmp, null, "no dated GMP recorded → none shown");
  assert.equal(input.overview, "Anjali Labtech makes laboratory equipment for hospitals and research labs across India.");

  const legacy = storyInputFromIpo({ ...anjali(), type: "NSE SME", openDate: "O7 AUG", closeDate: "11 AUG", issueSize: "50 lakh", allotmentLink: "http://insecure", gmpHistory: [{ date: "2026-08-10", value: "5" }, { date: "11 AUG", value: "9" }], subscription: "Not yet" });
  assert.equal(legacy.category, "SME");
  assert.deepEqual([legacy.dates.open, legacy.dates.close], [null, null], "year-less / typo dates are not guessed");
  assert.equal(legacy.issue_size_cr, null, "lakh figures are not converted");
  assert.equal(legacy.allotment_url, null, "only https registrar links");
  assert.deepEqual(legacy.gmp, { value: 5, as_of: "2026-08-10" }, "latest DATED GMP only");
  assert.equal(legacy.subscription_total, null);
  assert.throws(() => storyInputFromIpo({ name: "X", slug: "Bad Slug" }), /no valid name or slug/);
});

test("parsers handle real IPOWEB formats", () => {
  assert.deepEqual(parsePriceBand("166 - 175"), { min: 166, max: 175 });
  assert.deepEqual(parsePriceBand("81"), { min: 81, max: 81 });
  assert.equal(parsePriceBand("TBA"), null);
  assert.equal(parseIssueSizeCr("290 Cr"), 290);
  assert.equal(parseIssueSizeCr("1,200 crore"), 1200);
  assert.equal(parseIssueSizeCr("12,00,000 shares"), null);
  assert.equal(latestDatedGmp([{ date: "2026-12-15", value: "0" }, { date: "2026-12-16", value: "₹-3" }])?.value, -3);
  const long = `${"Word ".repeat(70)}End. ${"More ".repeat(40)}`;
  assert.ok(overviewText(long)!.length <= 420);
});

/* ------------------------------------ edit rules ------------------------------------ */

test("edits: allowed fields only; name fixed; slug locked after publishing; invalid input rejected with issues", () => {
  const input = storyInputFromIpo(anjali());
  const next = applyEdit({ input, publishedAt: null }, { headline: "Anjali Labtech IPO: 103x subscribed", slug: "anjali-labtech-ipo", category: "SME" });
  assert.deepEqual([next.headline, next.slug, next.category], ["Anjali Labtech IPO: 103x subscribed", "anjali-labtech-ipo", "SME"]);
  assert.throws(() => applyEdit({ input, publishedAt: null }, { name: "Other Co" }), /cannot be edited/);
  assert.throws(() => applyEdit({ input, publishedAt: new Date() }, { slug: "new-url" }), /cannot change after the story has been published/);
  assert.throws(() => applyEdit({ input, publishedAt: null }, { slug: "ipoweb-local-test-limited" }), /reserved for test stories/);
  try {
    applyEdit({ input, publishedAt: null }, { slides: [{ cta_href: "https://evil.example/x" }, null, null, null, null, { text: "<script>" }] });
    assert.fail("should reject");
  } catch (e) {
    assert.ok(e instanceof StoryError);
    assert.match(e.issues.join("\n"), /slides\[0\]\.cta_href: an https:\/\/ipoweb\.in\/\.\.\. page/);
    assert.match(e.issues.join("\n"), /slides\[5\]\.text: plain text/);
  }
  assert.equal(uniqueSlug("anjali-labtech-limited", new Set(["anjali-labtech-limited", "anjali-labtech-limited-2"])), "anjali-labtech-limited-3");
  assert.ok(isFictionalSlug("example-tech-limited"));
});

/* ------------------------------------ publish pipeline ------------------------------------ */

const CLOUD_POSTER = "https://res.cloudinary.com/kmrozctf/image/upload/v1/ipoweb/web-stories/posters/anjali-labtech-limited-1.jpg";
function fakeDeps(over: Partial<PublishDeps> = {}) {
  const calls = { upload: 0, destroy: 0 };
  const deps: PublishDeps = {
    layoutProblems: async () => [], uncovered: () => [], renderPoster: async () => Buffer.from("jpeg"),
    uploadPoster: async () => { calls.upload++; return { url: CLOUD_POSTER, publicId: "ipoweb/web-stories/posters/anjali-labtech-limited-1" }; },
    destroyPoster: async () => { calls.destroy++; }, validateAmp: async () => ({ errors: [], warnings: [] }), now: () => new Date("2026-12-30T12:00:00Z"), ...over,
  };
  return { deps, calls };
}

test("publish pipeline: passes → absolute brand backgrounds, Cloudinary poster, original publish date kept", async () => {
  const { deps } = fakeDeps();
  const first = await runPublishPipeline(storyInputFromIpo(anjali()), new Date("2026-12-28T11:00:00Z"), deps);
  assert.ok(first.ok);
  if (!first.ok) return;
  assert.match(first.html, /<amp-img src="https:\/\/ipoweb\.in\/web-stories\/_brand\/mainboard-1\.webp" layout="fill" alt="">/);
  assert.match(first.html, new RegExp(`poster-portrait-src="${CLOUD_POSTER.replace(/[.]/g, "\\.")}"`));
  assert.match(first.html, /"datePublished":"2026-12-28T11:00:00\.000Z","dateModified":"2026-12-30T12:00:00\.000Z"/);
  assert.match(first.html, /<link rel="canonical" href="https:\/\/ipoweb\.in\/web-stories\/anjali-labtech-limited">/);
  assert.doesNotMatch(first.html, /noindex|ipoweb-story-mode/);
});

test("publish pipeline: any failed check publishes nothing; a failed AMP validation deletes the uploaded poster", async () => {
  const layout = fakeDeps({ layoutProblems: async () => ["Text does not fit"] });
  const r1 = await runPublishPipeline(storyInputFromIpo(anjali()), null, layout.deps);
  assert.deepEqual([r1.ok, layout.calls.upload], [false, 0], "layout failure: nothing uploaded");
  const amp = fakeDeps({ validateAmp: async () => ({ errors: ["line 1:1 X: bad"], warnings: [] }) });
  const r2 = await runPublishPipeline(storyInputFromIpo(anjali()), null, amp.deps);
  assert.equal(r2.ok, false);
  if (!r2.ok) assert.match(r2.errors[0], /^AMP validator: /);
  assert.deepEqual([amp.calls.upload, amp.calls.destroy], [1, 1]);
  const fonts = fakeDeps({ uncovered: () => ["🚀"] });
  assert.equal((await runPublishPipeline(storyInputFromIpo(anjali()), null, fonts.deps)).ok, false);
  const fictional = await runPublishPipeline({ ...storyInputFromIpo(anjali()), slug: "example-tech-limited" }, null, fakeDeps().deps);
  assert.equal(fictional.ok, false);
});

test("publish pipeline with the real layout check, fonts and the OFFICIAL AMP validator (poster upload faked)", async () => {
  const fonts = await import("@/scripts/web-stories/fonts.mjs");
  const { checkStoryLayout } = await import("@/scripts/web-stories/layout-check.mjs");
  const amp = (await import("amphtml-validator")).default;
  const validator = await amp.getInstance();
  const { deps } = fakeDeps({
    layoutProblems: async (input) => (await checkStoryLayout(input)).filter((r) => !r.ok).map((r) => `${r.page} ${r.viewport}`),
    uncovered: fonts.uncoveredCharacters,
    validateAmp: async (html) => {
      const res = validator.validateString(html);
      return { errors: res.errors.filter((e) => e.severity === "ERROR").map((e) => e.message), warnings: res.errors.filter((e) => e.severity !== "ERROR").map((e) => e.message) };
    },
  });
  const result = await runPublishPipeline(storyInputFromIpo(anjali()), null, deps);
  assert.deepEqual(result.ok ? [] : result.errors, [], "real Anjali data passes layout, fonts and the official validator");
  assert.ok(result.ok && result.warnings.length === 0, "no AMP warnings");
  const preview = previewStoryHtml(storyInputFromIpo(anjali()), { publishedAt: null, updatedAt: new Date() });
  const pv = validator.validateString(preview);
  assert.equal(pv.status, "PASS", "admin preview is valid AMP too");
  assert.match(preview, /noindex, nofollow/);
  assert.match(preview, new RegExp(`src="${brandBackground("MAINBOARD", 1)}"`), "preview uses local brand backgrounds");
});

/* ------------------------------------ repository flows (in-memory) ------------------------------------ */

/** Editorial approval as the Publish panel sends it (no warnings expected for these stories). */
const APPROVE = { editorial: true, sourceVerified: false, acknowledgedWarnings: [] as string[] };

test("store: create → save draft → publish → edit (published copy unchanged) → republish (date kept) → unpublish → delete", async () => {
  const repo = await import("@/lib/webStoryStore/repository");
  const col = fakeCollection();
  const ipos = fakeCollection([anjali() as unknown as Doc]);
  const t0 = new Date("2026-12-28T10:00:00Z");
  const id = await repo.createStoryFromIpo("64b7f0c2a1b2c3d4e5f60718", { col: asCol(col), ipos: asCol(ipos), now: t0 });
  const id2 = await repo.createStoryFromIpo("64b7f0c2a1b2c3d4e5f60718", { col: asCol(col), ipos: asCol(ipos), now: t0 });
  assert.deepEqual(col.docs.map((d) => d.slug), ["anjali-labtech-limited", "anjali-labtech-limited-2"], "duplicate slugs avoided");

  assert.deepEqual(await repo.publishedStoryCards(asCol(col)), [], "drafts are never listed");
  assert.equal(await repo.publishedStoryHtml("anjali-labtech-limited", asCol(col)), null, "drafts are never served");

  await repo.saveStoryDraft(id, { headline: "Anjali Labtech IPO: subscribed 103 times" }, { col: asCol(col) });
  const { deps } = fakeDeps({ now: () => new Date("2026-12-28T11:00:00Z") });
  await repo.publishStory(id, deps, asCol(col), { approval: APPROVE });
  const html1 = await repo.publishedStoryHtml("anjali-labtech-limited", asCol(col));
  assert.match(html1!, /Anjali Labtech IPO: subscribed 103 times/);
  const cards = await repo.publishedStoryCards(asCol(col));
  assert.deepEqual(cards.map((c) => [c.slug, c.ipoId, c.poster]), [["anjali-labtech-limited", "64b7f0c2a1b2c3d4e5f60718", CLOUD_POSTER]]);

  await repo.saveStoryDraft(id, { headline: "Edited after publishing" }, { col: asCol(col) });
  assert.match((await repo.publishedStoryHtml("anjali-labtech-limited", asCol(col)))!, /subscribed 103 times/, "saving a draft never changes the public story");
  assert.equal((await repo.adminGetStory(id, asCol(col))).hasUnpublishedChanges, true);

  await repo.publishStory(id, fakeDeps({ now: () => new Date("2026-12-29T09:00:00Z") }).deps, asCol(col), { approval: APPROVE });
  const doc = col.docs.find((d) => String(d._id) === id) as unknown as WebStoryDocument;
  assert.equal(doc.publishedAt?.toISOString(), "2026-12-28T11:00:00.000Z", "original published date kept");
  assert.equal(doc.lastPublishedAt?.toISOString(), "2026-12-29T09:00:00.000Z", "modified date moves");
  assert.match((await repo.publishedStoryHtml("anjali-labtech-limited", asCol(col)))!, /Edited after publishing/);

  await assert.rejects(repo.deleteDraftStory(id, asCol(col)), /Only a draft that was never published can be deleted/);
  await repo.unpublishStory(id, { col: asCol(col) });
  assert.equal(await repo.publishedStoryHtml("anjali-labtech-limited", asCol(col)), null, "unpublished: gone from the public route");
  assert.deepEqual(await repo.publishedStoryCards(asCol(col)), [], "unpublished: gone from cards/sitemap");
  await repo.publishStory(id, fakeDeps({ now: () => new Date("2026-12-30T09:00:00Z") }).deps, asCol(col), { approval: APPROVE });
  assert.equal((col.docs.find((d) => String(d._id) === id) as unknown as WebStoryDocument).publishedAt?.toISOString(), "2026-12-28T11:00:00.000Z", "republish after unpublish keeps the first date");

  const dupId = await repo.duplicateStory(id, { col: asCol(col) });
  const dup = col.docs.find((d) => String(d._id) === dupId) as unknown as WebStoryDocument;
  assert.deepEqual([dup.slug, dup.status, dup.published, dup.publishedAt], ["anjali-labtech-limited-copy", "draft", null, null]);
  await repo.deleteDraftStory(id2, asCol(col));
  assert.equal(col.docs.some((d) => String(d._id) === id2), false);
});

test("store: failed publish records the reasons and keeps the story private", async () => {
  const repo = await import("@/lib/webStoryStore/repository");
  const col = fakeCollection();
  const ipos = fakeCollection([anjali() as unknown as Doc]);
  const id = await repo.createStoryFromIpo("64b7f0c2a1b2c3d4e5f60718", { col: asCol(col), ipos: asCol(ipos) });
  await assert.rejects(repo.publishStory(id, fakeDeps({ validateAmp: async () => ({ errors: ["bad tag"], warnings: [] }) }).deps, asCol(col), { approval: APPROVE }), (e: unknown) => e instanceof StoryError && e.status === 422 && /AMP validator: bad tag/.test(e.issues.join()));
  const doc = col.docs[0] as unknown as WebStoryDocument;
  assert.deepEqual([doc.status, doc.published, doc.lastValidation?.ok], ["draft", null, false]);
  assert.equal(await repo.publishedStoryHtml(doc.slug, asCol(col)), null);
  assert.equal(await repo.publishedStoryHtml("../../etc/passwd", asCol(col)), null, "unsafe slugs never reach the database");
});

/* ------------------------------------ routes ------------------------------------ */

test("admin Web Stories APIs require an admin session (401 without login, 403 cross-site)", async () => {
  const list = await import("@/app/api/admin/web-stories/route");
  const one = await import("@/app/api/admin/web-stories/[id]/route");
  const actions = await import("@/app/api/admin/web-stories/[id]/actions/route");
  const preview = await import("@/app/api/admin/web-stories/[id]/preview/route");
  const upload = await import("@/app/api/admin/web-stories/upload/route");
  const params = Promise.resolve({ id: "64b7f0c2a1b2c3d4e5f60718" });
  const req = (method: string, headers: Record<string, string> = {}) => new Request("https://ipoweb.in/api/admin/web-stories", { method, headers: { "content-type": "application/json", ...headers }, body: method === "GET" ? undefined : JSON.stringify({ action: "publish", ipoId: "x" }) });
  for (const res of [await list.GET(req("GET")), await list.POST(req("POST")), await one.GET(req("GET"), { params }), await one.PATCH(req("PATCH"), { params }), await one.DELETE(req("DELETE"), { params }), await actions.POST(req("POST"), { params }), await preview.GET(req("GET"), { params }), await upload.POST(req("POST"))]) {
    assert.equal(res.status, 401);
  }
  assert.equal((await actions.POST(req("POST", { origin: "https://evil.example", host: "ipoweb.in" }), { params })).status, 403, "cross-site publish blocked");
  const proxy = readFileSync("proxy.ts", "utf8");
  assert.match(proxy, /matcher: \["\/ipo\/:slug", "\/admin", "\/admin\/:path\*", "\/api\/admin\/:path\*"\]/, "admin pages and APIs are behind the login gate");
});

test("public story route: unknown, unsafe and test slugs return 404 noindex without a database lookup", async () => {
  const route = await import("@/app/web-stories/[slug]/route");
  for (const slug of ["Bad_Slug", "example-tech-limited", "ipoweb-local-test-limited", "..%2F..%2Fetc"]) {
    const res = await route.GET(new Request(`https://ipoweb.in/web-stories/${slug}`), { params: Promise.resolve({ slug }) });
    assert.equal(res.status, 404, slug);
    assert.equal(res.headers.get("x-robots-tag"), "noindex");
  }
});

test("public HTML helper keeps uploaded backgrounds and turns brand paths into absolute URLs", () => {
  const input = { ...storyInputFromIpo(anjali()), slides: [{ background: "https://res.cloudinary.com/kmrozctf/image/upload/v1/ipoweb/web-stories/backgrounds/custom.webp" }, null, null, null, null, null] } as StoryInput;
  const html = publicStoryHtml({ ...input, published_at: "2026-12-28T11:00:00.000Z", updated_at: "2026-12-30T12:00:00.000Z" }, CLOUD_POSTER);
  assert.match(html, /<amp-img src="https:\/\/res\.cloudinary\.com\/kmrozctf\/image\/upload\/v1\/ipoweb\/web-stories\/backgrounds\/custom\.webp" layout="fill"/);
  assert.match(html, /<amp-img src="https:\/\/ipoweb\.in\/web-stories\/_brand\/mainboard-2\.webp" layout="fill"/);
  assert.doesNotMatch(html, /src="\/web-stories\//, "no relative image paths in published HTML");
});
