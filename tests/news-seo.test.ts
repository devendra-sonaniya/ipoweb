import { test } from "node:test";
import assert from "node:assert/strict";
import type { Collection } from "mongodb";
import {
  buildNewsArticleJsonLd, editableSeo, effectiveNewsSeo, generateSeoDescription, generateSeoKeywords, generateSeoSlug,
  generateSeoTitle, newsArticleSchemaIssues, phraseIn, resolveNewsSeoForSave, SEO_DESCRIPTION_RANGE, SEO_TITLE_RANGE,
} from "@/lib/marketNews/seo";
import { buildNewsSeoReport } from "@/lib/marketNews/seoQuality";
import { emptyNewsFields, parseNewsFields, type NewsFields } from "@/lib/marketNews/schema";
import { fromFields, validateForm } from "@/app/admin/market-news/_components/newsForm";
import { manualSeoFields, typedSeoFrom } from "@/lib/marketNews/seo";
import { createPageMetadata } from "@/lib/seo";

const SITE = { url: "https://ipoweb.in", name: "IPOWEB", logo: "https://ipoweb.in/icon.jpg" };
const article = (o: Partial<NewsFields> = {}): NewsFields => ({
  ...emptyNewsFields(),
  title: "Acme Tech IPO subscribed 45 times on final day; retail portion booked 12 times",
  category: "ipo-news",
  summary: "Acme Tech's ₹500 crore IPO closed with 45.2 times subscription, led by QIBs at 98 times.",
  content: "Acme Tech Ltd's initial public offering closed on 12 December 2026 with an overall subscription of 45.2 times. The price band was ₹95–100 per share. Retail investors bid 12 times their quota. The shares are expected to list on NSE and BSE on 17 December 2026.",
  featuredImage: { url: "https://res.cloudinary.com/demo/image/upload/v1/ipoweb/market-news/a.jpg", alt: "Acme Tech IPO subscription", publicId: "a", width: 1200, height: 675 },
  sourceName: "NSE", sourceUrl: "https://www.nseindia.com/", tags: ["Acme Tech", "IPO subscription", "unrelated tag"],
  ...o,
});
const textOf = (a: NewsFields) => `${a.title} ${a.summary} ${a.content}`;

test("1. category variety: titles ≤ 60, descriptions within range, keywords only from the article", () => {
  const samples = [
    article(),
    article({ category: "company-results", title: "Infosys Q2 results: net profit rises 8.4% to ₹6,812 crore; revenue up 5%", summary: "Infosys reported a Q2 net profit of ₹6,812 crore, up 8.4% year on year, while revenue grew 5%.", content: "Infosys Ltd posted net profit of ₹6,812 crore for the September quarter. Revenue rose 5% to ₹40,986 crore. The board declared an interim dividend of ₹21 per share." , tags: [] }),
    article({ category: "stock-market", title: "Sensex jumps 900 points, Nifty 50 closes above 26,000 as banks rally", summary: "Indian equity benchmarks rallied on Tuesday with the Sensex up 900 points and the Nifty 50 above 26,000.", content: "The BSE Sensex rose 900 points to close at 85,120. The Nifty 50 ended above 26,000 for the first time. Bank Nifty gained 1.8% as private lenders led the rally.", tags: [] }),
  ];
  for (const a of samples) {
    const title = generateSeoTitle(a.title);
    assert.ok(title.length <= SEO_TITLE_RANGE[1], `${title} (${title.length})`);
    assert.doesNotMatch(title, /\s(and|of|to|the|on|as)$/i, "no dangling word");
    const description = generateSeoDescription(a.summary, a.content);
    assert.ok(description.length <= SEO_DESCRIPTION_RANGE[1] && description.length >= 100, `${description.length}: ${description}`);
    const k = generateSeoKeywords(a);
    assert.ok(k.primary, `primary for ${a.title}`);
    for (const kw of [k.primary, ...k.secondary]) assert.ok(phraseIn(textOf(a), kw), `"${kw}" appears in the article`);
    assert.ok(k.secondary.length >= 2 && k.secondary.length <= 6, JSON.stringify(k));
  }
  assert.equal(generateSeoKeywords(samples[0]).primary, "Acme Tech IPO");
  assert.ok(!generateSeoKeywords(samples[0]).secondary.includes("unrelated tag"), "a tag not in the text is not used");
  assert.match(generateSeoTitle(samples[1].title), /₹6,812 crore|8\.4%/, "figures preserved whole");
  assert.equal(generateSeoTitle("Short headline here"), "Short headline here | IPOWEB", "brand only when it fits");
});

test("2. different articles get different titles, descriptions, keywords and slugs", () => {
  const a = article(), b = article({ title: "Tata Capital IPO GMP falls to ₹12 ahead of allotment", summary: "The grey market premium of Tata Capital IPO fell to ₹12 on Friday ahead of the share allotment.", content: "Tata Capital IPO GMP was ₹12 on Friday. The allotment status is expected on Monday." });
  const [sa, sb] = [effectiveNewsSeo(a), effectiveNewsSeo(b)];
  assert.notEqual(sa.title, sb.title); assert.notEqual(sa.description, sb.description); assert.notEqual(sa.keywords.primary, sb.keywords.primary);
  assert.notEqual(generateSeoSlug(a.title), generateSeoSlug(b.title));
  assert.equal(sb.keywords.primary, "Tata Capital IPO");
});

test("3. no AI: generation works with no API key and never touches the network", async () => {
  const saved = process.env.OPENAI_API_KEY; delete process.env.OPENAI_API_KEY;
  const realFetch = globalThis.fetch; globalThis.fetch = (() => { throw new Error("network must not be used"); }) as typeof fetch;
  try {
    const { values, issues } = resolveNewsSeoForSave(article());
    assert.deepEqual(issues, []);
    assert.equal(values.seoSource, "auto");
    assert.ok(values.seoTitle && values.seoDescription && values.seoKeywords.primary);
  } finally { globalThis.fetch = realFetch; if (saved !== undefined) process.env.OPENAI_API_KEY = saved; }
});

/** In-memory stand-in for the parts of the news collection used by uniqueSlug / withSeo. */
const fakeCollection = (docs: Array<Partial<NewsFields> & { slug: string; status?: string }>) => ({
  findOne: async (q: { slug: string }) => docs.find((d) => d.slug === q.slug) ?? null,
  find: () => ({ limit: () => ({ toArray: async () => docs.filter((d) => d.status !== "archived") }) }),
}) as unknown as Collection<never>;

test("4. duplicate slugs: automatic slug gets -2; an explicit duplicate is rejected; readable short slug", async () => {
  const { uniqueSlug } = await import("@/lib/marketNews/repository");
  const a = article();
  const auto = generateSeoSlug(a.title);
  assert.ok(auto.length <= 70 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(auto), auto);
  assert.doesNotMatch(auto, /-(on|the|of)-/, "filler words removed");
  const col = fakeCollection([{ slug: auto }]);
  assert.equal(await uniqueSlug(col as never, a), `${auto}-2`);
  await assert.rejects(uniqueSlug(col as never, { ...a, slug: auto }), (e: Error & { status?: number }) => e.status === 409);
  assert.equal(generateSeoSlug("Upcoming IPO December 2026: 14 Mainboard & SME IPOs — opening date, price band and issue size"), "upcoming-ipo-december-2026-14-mainboard-sme-ipos-opening-date-price-band-issue-size".slice(0, 70).replace(/-[^-]*$/, ""));
});

test("5. manual SEO always wins; partial manual input keeps the typed field and generates the rest", () => {
  const manual = resolveNewsSeoForSave(article({ seoTitle: "My exact title", seoDescription: "My exact description.", seoKeywords: { primary: "my keyword", secondary: ["a", "b"] } }));
  assert.deepEqual([manual.values.seoTitle, manual.values.seoDescription, manual.values.seoKeywords.primary, manual.values.seoKeywords.secondary, manual.values.seoSource], ["My exact title", "My exact description.", "my keyword", ["a", "b"], "manual"]);
  const partial = resolveNewsSeoForSave(article({ seoTitle: "Typed title only" }));
  assert.equal(partial.values.seoTitle, "Typed title only");
  assert.equal(partial.values.seoDescription, generateSeoDescription(article().summary, article().content));
  assert.equal(partial.values.seoSource, "manual");
  // Admin form: automatic SEO opens empty (preview shows generated values); manual SEO is shown as typed.
  assert.deepEqual(editableSeo({ ...manual.values, seoSource: "auto", seoManualFields: [] }), { seoTitle: "", seoDescription: "", primary: "", secondary: "" });
  assert.deepEqual(partial.values.seoManualFields, ["title"]);
  assert.equal(editableSeo(manual.values).seoTitle, "My exact title");
});

test("6. NewsArticle JSON-LD is complete and valid; author is Person or Organization as appropriate", () => {
  const base = { ...article(), slug: "acme-tech-ipo", publishedAt: "2026-12-12T10:00:00.000Z", updatedAt: "2026-12-12T11:00:00.000Z" };
  const site = { ...SITE, articleUrl: "https://ipoweb.in/market-news/acme-tech-ipo" };
  const desk = buildNewsArticleJsonLd(base, site);
  assert.deepEqual(newsArticleSchemaIssues(desk), []);
  assert.deepEqual(desk.author, { "@type": "Organization", name: "IPOWEB News Desk", url: "https://ipoweb.in/" });
  assert.equal(JSON.parse(JSON.stringify(desk)).mainEntityOfPage, site.articleUrl);
  assert.match(String(desk.keywords), /^Acme Tech IPO, /);
  assert.deepEqual(buildNewsArticleJsonLd({ ...base, author: "Priya Sharma" }, site).author, { "@type": "Person", name: "Priya Sharma" });
  assert.deepEqual(newsArticleSchemaIssues({ ...desk, datePublished: null, image: [] }), ["image", "datePublished"]);
});

test("7. canonical URL is the self URL and matches the sitemap URL form", () => {
  const meta = createPageMetadata({ title: "t", description: "d", path: "/market-news/acme-tech-ipo" });
  assert.equal((meta.alternates?.canonical as string), "https://ipoweb.in/market-news/acme-tech-ipo");
  assert.equal((meta.openGraph as { url?: string }).url, "https://ipoweb.in/market-news/acme-tech-ipo");
});

test("8. quality checks: drafts in sitemap, duplicate titles, missing alt and invalid schema are reported", () => {
  const pub = (slug: string, o: Partial<NewsFields> = {}) => ({ ...article(o), slug, status: "published", publishedAt: "2026-12-12T10:00:00.000Z", updatedAt: "2026-12-12T10:00:00.000Z" });
  const report = buildNewsSeoReport([
    pub("one"), pub("two"), // same headline → duplicate effective title
    { ...pub("three", { title: "Different news headline about Sensex", featuredImage: { ...article().featuredImage, alt: "" } }) },
    { ...pub("draft-one"), status: "draft" },
  ], ["one", "two", "three", "draft-one"], SITE);
  assert.deepEqual(report.duplicateTitles.map((i) => i.slug).sort(), ["one", "two"]);
  assert.deepEqual(report.draftsInSitemap.map((i) => i.slug), ["draft-one"]);
  assert.deepEqual(report.missingImageAlt.map((i) => i.slug), ["three"]);
  assert.deepEqual(report.invalidJsonLd, []);
  assert.equal(report.missingStoredSeo.length, 3, "articles without stored SEO are listed (generated on display)");
  assert.deepEqual(buildNewsSeoReport([pub("ok")], ["ok"], SITE).draftsInSitemap, []);
});

test("9. older articles without stored SEO get complete metadata generated when displayed", () => {
  const legacy = { ...article(), seoTitle: "", seoDescription: "" } as Partial<NewsFields> & NewsFields;
  delete (legacy as { seoKeywords?: unknown }).seoKeywords; delete (legacy as { seoSource?: unknown }).seoSource;
  const seo = effectiveNewsSeo(legacy);
  assert.equal(seo.source, "auto");
  assert.ok(seo.title.length <= 60 && seo.description.length >= 100 && seo.keywords.primary === "Acme Tech IPO");
  const legacyManual = effectiveNewsSeo({ ...legacy, seoTitle: "Old manual title" });
  assert.equal(legacyManual.title, "Old manual title"); assert.equal(legacyManual.source, "manual");
});

test("10. publishing workflow: old payloads still parse; automatic titles are made unique; a typed duplicate is rejected", async () => {
  const { withSeo } = await import("@/lib/marketNews/repository");
  const { seoKeywords: _k, seoSource: _s, ...oldPayload } = article(); void _k; void _s;
  const parsed = parseNewsFields(JSON.parse(JSON.stringify(oldPayload)));
  assert.ok(parsed.fields, JSON.stringify(parsed.issues));
  assert.deepEqual(parsed.fields!.seoKeywords, { primary: "", secondary: [] });

  const a = article();
  const taken = fakeCollection([{ slug: "existing", title: a.title, summary: a.summary, status: "published" }]);
  const now = new Date("2026-12-17T06:00:00Z");
  const saved = await withSeo(taken as never, a, now);
  assert.notEqual(saved.seoTitle.toLowerCase(), generateSeoTitle(a.title).toLowerCase(), "automatic title made unique");
  assert.ok(saved.seoTitle.length <= 60, saved.seoTitle);
  assert.match(saved.seoTitle, /IPO News|17 Dec 2026/);
  await assert.rejects(withSeo(taken as never, { ...a, seoTitle: generateSeoTitle(a.title) }, now), (e: Error & { status?: number }) => e.status === 409);
  const fresh = await withSeo(fakeCollection([]) as never, a, now);
  assert.equal(fresh.seoTitle, generateSeoTitle(a.title));
  assert.equal(fresh.seoSource, "auto");
});

test("real-headline regressions: Title Case verbs, numbers, dates, brand and Hindi endings", () => {
  const atomberg = article({ title: "Atomberg Technologies Fixes IPO Price Band at ₹120–₹127", summary: "Atomberg Technologies IPO opens on December 11 with a price band of ₹120–₹127.", content: "Temasek-backed Atomberg Technologies IPO will open on December 11 and close on December 15. The grey market premium is ₹20.", tags: [] });
  const k = generateSeoKeywords(atomberg);
  assert.equal(k.primary, "Atomberg Technologies IPO");
  assert.ok(k.secondary.every((s) => !/Fixes|^December|^\d|IPOWEB/.test(s)), JSON.stringify(k.secondary));
  const calendar = article({ title: "IPO Calendar Next Week: 5 Mainboard और 6 SME IPO खुलने की तैयारी", summary: "Next week 5 Mainboard and 6 SME IPOs open. IPOWEB tracks them.", content: "The IPO Calendar Next Week has 5 Mainboard and 6 SME IPO listings. IPOWEB covers all of them.", tags: [] });
  const kc = generateSeoKeywords(calendar);
  assert.equal(kc.primary, "IPO Calendar Next Week", "a number is never the company name");
  assert.ok(!kc.secondary.some((s) => /^\d|^IPOWEB$/i.test(s)), JSON.stringify(kc.secondary));
  assert.doesNotMatch(generateSeoTitle("IPO Calendar Next Week: 5 Mainboard और 6 SME IPO खुलने की तैयारी पूरी, निवेशकों के लिए बड़ा मौका"), /\s(की|के|और|में)$/, "no dangling Hindi word");
  assert.equal(generateSeoKeywords(article({ title: "Sensex jumps 900 points, Nifty 50 closes above 26,000", summary: "Sensex and Nifty 50 rallied.", content: "The Sensex rose. The Nifty 50 closed higher.", tags: [] })).primary, "Sensex");
});

/* ---------------- Workflow scenarios (per-field manual vs automatic tracking) ---------------- */

const NOW = new Date("2026-12-17T06:00:00Z");
/** Saves like the admin editor does: article → form state → (edit) → payload → server SEO step. */
async function saveThroughEditor(saved: NewsFields, edit: (state: ReturnType<typeof fromFields>) => ReturnType<typeof fromFields> = (x) => x) {
  const { withSeo } = await import("@/lib/marketNews/repository");
  const check = validateForm(edit(fromFields(saved)), "publish");
  assert.deepEqual(check.blocking, [], JSON.stringify(check.blocking));
  return withSeo(fakeCollection([]) as never, check.fields!, NOW);
}

test("workflow: new article publish — every SEO field automatic and recorded as automatic", async () => {
  const { withSeo } = await import("@/lib/marketNews/repository");
  const saved = await withSeo(fakeCollection([]) as never, article(), NOW);
  assert.equal(saved.seoSource, "auto");
  assert.deepEqual(saved.seoManualFields, []);
  assert.ok(saved.seoTitle && saved.seoDescription && saved.seoKeywords.primary);
  // Reopened in the editor: automatic fields stay identifiable (empty inputs, preview shows the values).
  const state = fromFields(saved);
  assert.deepEqual([state.seoTitle, state.seoDescription, state.seoPrimaryKeyword, state.seoSecondaryText], ["", "", "", ""]);
});

test("workflow: editing a published article regenerates only automatic fields; manual fields are never overwritten", async () => {
  // Published with a typed title; description and keywords automatic.
  const first = await saveThroughEditor(article(), (st) => ({ ...st, seoTitle: "Acme Tech IPO: Day 3 subscription update" }));
  assert.deepEqual(first.seoManualFields, ["title"]);
  const state = fromFields(first);
  assert.equal(state.seoTitle, "Acme Tech IPO: Day 3 subscription update", "manual title shown as typed");
  assert.equal(state.seoDescription, "", "automatic description shown as automatic");
  // Admin changes the headline and summary.
  const second = await saveThroughEditor(first, (st) => ({ ...st, title: "Beta Foods IPO subscribed 30 times on the last day of bidding", summary: "Beta Foods' ₹300 crore IPO was subscribed 30 times, with retail investors bidding 9 times." , content: "Beta Foods IPO closed with 30 times subscription. Retail investors bid 9 times their quota. Beta Foods will list on NSE." }));
  assert.equal(second.seoTitle, "Acme Tech IPO: Day 3 subscription update", "manual title untouched");
  assert.match(second.seoDescription, /Beta Foods/, "automatic description regenerated from the new summary");
  assert.equal(second.seoKeywords.primary, "Beta Foods IPO", "automatic keywords regenerated");
  assert.deepEqual(second.seoManualFields, ["title"]);
  // Clearing a manual field turns it back to automatic.
  const third = await saveThroughEditor(second, (st) => ({ ...st, seoTitle: "" }));
  assert.equal(third.seoTitle, generateSeoTitle("Beta Foods IPO subscribed 30 times on the last day of bidding"));
  assert.deepEqual(third.seoManualFields, []);
});

test("workflow: re-publishing without changes keeps identical SEO (stable, idempotent)", async () => {
  const once = await saveThroughEditor(article());
  const twice = await saveThroughEditor(once);
  assert.deepEqual([twice.seoTitle, twice.seoDescription, twice.seoKeywords, twice.seoManualFields], [once.seoTitle, once.seoDescription, once.seoKeywords, once.seoManualFields]);
});

test("workflow: quick-publishing an existing draft regenerates automatic fields and keeps manual ones", async () => {
  const { withSeo } = await import("@/lib/marketNews/repository");
  const draft = await withSeo(fakeCollection([]) as never, article({ seoDescription: "Typed draft description." }), NOW);
  // Headline edited after the draft was saved (stored automatic values are now out of date).
  const stored = { ...draft, title: "Gamma Steel IPO allotment status out; GMP at ₹18", summary: "Gamma Steel IPO allotment has been finalised and the grey market premium is ₹18.", content: "Gamma Steel IPO allotment status is now available on the registrar site. The GMP is ₹18." };
  const published = await withSeo(fakeCollection([]) as never, { ...stored, ...typedSeoFrom(stored) }, NOW); // same step as applyNewsAction("publish")
  assert.equal(published.seoTitle, generateSeoTitle(stored.title), "automatic title follows the new headline");
  assert.equal(published.seoDescription, "Typed draft description.", "manual description kept");
  assert.equal(published.seoKeywords.primary, "Gamma Steel IPO");
  assert.deepEqual(published.seoManualFields, ["description"]);
});

test("workflow: articles saved before per-field tracking — stored title/description treated as manual", () => {
  const legacy = { ...article(), seoTitle: "Old typed title", seoDescription: "", seoKeywords: { primary: "", secondary: [] } } as NewsFields;
  delete (legacy as { seoManualFields?: unknown }).seoManualFields; delete (legacy as { seoSource?: unknown }).seoSource;
  assert.deepEqual(manualSeoFields(legacy), ["title"]);
  assert.deepEqual(typedSeoFrom(legacy).seoTitle, "Old typed title");
  assert.equal(fromFields(legacy).seoTitle, "Old typed title");
  assert.equal(fromFields(legacy).seoDescription, "");
});

test("Hindi–English mixed headlines: readable slug with English names, IPO terms and numbers; title and keywords safe", async () => {
  assert.equal(generateSeoSlug("FII vs DII Data: विदेशी निवेशकों ने ₹456 करोड़ के शेयर बेचे"), "fii-vs-dii-data-investors-456-crore-shares");
  assert.equal(generateSeoSlug("IPO Calendar Next Week: 5 Mainboard और 6 SME IPO खुलने की तैयारी"), "ipo-calendar-next-week-5-mainboard-6-sme-ipo");
  assert.equal(generateSeoSlug("Reliance का मुनाफा 12% बढ़ा, ₹19,000 करोड़ पहुंचा".normalize("NFD")), "reliance-profit-12-19-000-crore", "decomposed Unicode handled");
  assert.doesNotMatch(generateSeoSlug("Tata Motors के शेयर में 5 दिन की तेजी"), /(^|-)5(-|$)/, "a number without an English or glossary neighbour is dropped");
  const mixed = article({ title: "Adani Energy Solutions को WBSEDCL से 2,500 MW Renewable Power Supply का LoA मिला", summary: "Adani Energy Solutions को WBSEDCL से 2,500 MW Renewable Power Supply का Letter of Award मिला है।", content: "Adani Energy Solutions ने बताया कि WBSEDCL से 2,500 MW Renewable Power Supply का LoA मिला।", tags: [] });
  const { withSeo } = await import("@/lib/marketNews/repository");
  const saved = await withSeo(fakeCollection([]) as never, mixed, NOW);
  assert.ok(saved.seoTitle.length <= 60 && !/\s(का|को|से|की)$/.test(saved.seoTitle), saved.seoTitle);
  assert.equal(saved.seoKeywords.primary, "Adani Energy Solutions");
  for (const k of [saved.seoKeywords.primary, ...saved.seoKeywords.secondary]) assert.ok(phraseIn(textOf(mixed), k), k);
  // Manual slug editing is still accepted as typed.
  const { uniqueSlug } = await import("@/lib/marketNews/repository");
  assert.equal(await uniqueSlug(fakeCollection([]) as never, { ...mixed, slug: "adani-energy-wbsedcl-2500-mw" }), "adani-energy-wbsedcl-2500-mw");
});
