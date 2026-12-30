import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { LINKS, renderStoryHtml, slideSvg, posterSvg, storyJsonLd, upsertStoriesSitemap, validateStoryInput, wrapWords } from "../scripts/web-stories/story.mjs";
import { generateStory } from "../scripts/web-stories/generate.mjs";

const example = () => JSON.parse(readFileSync("scripts/web-stories/examples/example-ipo.json", "utf8"));
const unknown = () => ({ ...example(), name: "Pending Data Ltd", category: "SME", slug: "pending-data-ltd", exchange: null, price_band: null, lot_size: null, issue_size_cr: null, gmp: null, subscription_total: null, dates: { open: null, close: null, allotment: null, listing: null }, allotment_url: null });
const text = (html: string) => html.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

test("input validation: example passes; missing, unknown, malformed and out-of-order values are reported", () => {
  assert.deepEqual(validateStoryInput(example()), []);
  assert.deepEqual(validateStoryInput(unknown()), [], "unknown values are null, not guessed");
  const { gmp: _g, ...missing } = example(); void _g;
  assert.match(validateStoryInput(missing).join("\n"), /Missing required field "gmp"/);
  assert.match(validateStoryInput({ ...example(), extra: 1 }).join("\n"), /Unknown field "extra"/);
  assert.match(validateStoryInput({ ...example(), slug: "Bad Slug" }).join("\n"), /slug/);
  assert.match(validateStoryInput({ ...example(), category: "OTHER" }).join("\n"), /category/);
  assert.match(validateStoryInput({ ...example(), price_band: { min: 600, max: 539 } }).join("\n"), /price_band/);
  assert.match(validateStoryInput({ ...example(), dates: { ...example().dates, listing: "2026-12-20" } }).join("\n"), /dates\.listing is before/);
  assert.match(validateStoryInput({ ...example(), allotment_url: "http://insecure.example" }).join("\n"), /allotment_url/);
  assert.match(validateStoryInput({ ...example(), updated_at: "yesterday" }).join("\n"), /updated_at/);
});

test("AMP document: required boilerplate, scripts, canonical, viewport and amp-story attributes", () => {
  const html = renderStoryHtml(example());
  assert.match(html, /^<!doctype html>\n<html ⚡ lang="en">\n<head>\n<meta charset="utf-8">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/ipoweb\.in\/web-stories\/example-tech-limited">/);
  assert.match(html, /<meta name="viewport" content="width=device-width">/);
  assert.match(html, /<script async src="https:\/\/cdn\.ampproject\.org\/v0\.js"><\/script>/);
  assert.match(html, /<script async custom-element="amp-story" src="https:\/\/cdn\.ampproject\.org\/v0\/amp-story-1\.0\.js"><\/script>/);
  assert.match(html, /<style amp-boilerplate>body\{-webkit-animation:-amp-start 8s steps\(1,end\) 0s 1 normal both;[\s\S]*<\/style><noscript><style amp-boilerplate>body\{-webkit-animation:none;-moz-animation:none;-ms-animation:none;animation:none\}<\/style><\/noscript>/);
  assert.match(html, /<amp-story standalone title="[^"]+" publisher="IPOWEB" publisher-logo-src="https:\/\/ipoweb\.in\/icon\.jpg" poster-portrait-src="https:\/\/ipoweb\.in\/web-stories\/example-tech-limited\/poster\.jpg">/);
  const css = html.match(/<style amp-custom>([\s\S]*?)<\/style>/)![1];
  assert.ok(Buffer.byteLength(css) < 75_000, "custom CSS under the AMP limit");
  assert.doesNotMatch(css, /!important/);
  assert.doesNotMatch(html, / style="/, "no inline style attributes");
  const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
  assert.deepEqual(scripts.filter((s) => !/cdn\.ampproject\.org|application\/ld\+json/.test(s)), [], "no custom JavaScript");
  assert.doesNotMatch(html, /<img\b/, "images use amp-img");
});

test("6 pages, each with a background slide, a text layer and an internal link as the last child", () => {
  const html = renderStoryHtml(example());
  const pages = html.match(/<amp-story-page id="[^"]+">[\s\S]*?<\/amp-story-page>/g)!;
  assert.equal(pages.length, 6);
  pages.forEach((page, i) => {
    assert.match(page, new RegExp(`<amp-img src="https://ipoweb\\.in/web-stories/example-tech-limited/slide-${i + 1}\\.webp" layout="fill" alt=""></amp-img>`));
    assert.match(page, /<amp-story-grid-layer template="vertical" class="layer">/);
    assert.match(page, /<amp-story-page-outlink layout="nodisplay" theme="dark"><a href="https:\/\/ipoweb\.in\/[^"]*">[^<]+<\/a><\/amp-story-page-outlink>\n<\/amp-story-page>$/, `page ${i + 1}: outlink last`);
  });
  for (const url of [LINKS.gmp, LINKS.allotment, LINKS.upcoming, LINKS.news, LINKS.home, "https://ipoweb.in/ipo/example-tech-limited"]) assert.ok(html.includes(`href="${url}"`), `links to ${url}`);
  assert.equal(LINKS.news, "https://ipoweb.in/market-news");
});

test("compliance: GMP always labelled unofficial; disclaimer and support contact on the final page", () => {
  const html = renderStoryHtml(example());
  const pages = html.match(/<amp-story-page id="[^"]+">[\s\S]*?<\/amp-story-page>/g)!;
  assert.match(text(pages[3]), /GMP Unofficial \+₹45 About \+8\.3% over the upper price band \(estimated, unofficial\)/);
  assert.match(text(pages[3]), /GMP is unofficial and unregulated; not from SEBI, NSE, BSE or the company/);
  assert.match(text(pages[3]), /GMP as of 24 Dec 2026, 11:00 am IST Total subscription 15\.12x As of 24 Dec 2026, 5:00 pm IST/, "GMP and subscription on one slide, each with its timestamp");
  assert.match(text(pages[5]), /GMP is an unofficial grey-market estimate, not from SEBI, NSE, BSE or the company\. IPOs carry market risk: read the RHP and consult a SEBI-registered adviser\. Not investment advice\./);
  assert.match(text(pages[5]), /ipowebsupport@gmail\.com/);
  assert.match(html, /<meta name="description" content="[^"]*GMP \+₹45 \(unofficial\)/);
  assert.match(posterSvg(example()), /GMP \+₹45 \(unofficial\)/, "poster labels GMP too");
});

test("missing data is shown as — / To be announced, never invented", () => {
  const html = renderStoryHtml(unknown());
  const t = text(html);
  assert.match(t, /Price band \(per share\) To be announced/);
  assert.match(t, /Opens To be announced Closes To be announced Allotment To be announced Listing To be announced/);
  assert.match(t, /— No GMP recorded on IPOWEB\./);
  assert.match(t, /Total subscription — No subscription figure recorded on IPOWEB\./);
  assert.doesNotMatch(t, /NaN|undefined|null|Infinity|Min\. investment|Issue size/);
  assert.match(t, /Find the registrar link on the IPOWEB allotment status page/);
  assert.match(posterSvg(unknown()), /Price band To be announced/);
});

test("NewsArticle JSON-LD matches the story; dates exactly as given; absolute URLs", () => {
  const ld = storyJsonLd(example());
  assert.equal(ld["@type"], "NewsArticle");
  assert.equal(ld.mainEntityOfPage["@id"], "https://ipoweb.in/web-stories/example-tech-limited");
  assert.equal(ld.datePublished, "2026-12-24T17:30:00+05:30", "first run: published = updated_at");
  assert.equal(ld.dateModified, "2026-12-24T17:30:00+05:30");
  assert.equal(storyJsonLd({ ...example(), published_at: "2026-12-22T10:00:00+05:30" }).datePublished, "2026-12-22T10:00:00+05:30");
  assert.deepEqual(ld.image, ["https://ipoweb.in/web-stories/example-tech-limited/poster.jpg"]);
  assert.ok(ld.headline.length <= 110 && ld.headline === ld.headline.trim());
  assert.equal(ld.publisher.name, "IPOWEB");
  const html = renderStoryHtml(example());
  assert.deepEqual(JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]), JSON.parse(JSON.stringify(ld)));
});

test("escaping: names with & < \" are safe in HTML, JSON-LD and SVG", () => {
  const d = { ...example(), name: `A&B <Script> "Quote" Ltd` };
  const html = renderStoryHtml(d);
  assert.doesNotMatch(html, /<Script>/);
  assert.match(html, /A&amp;B &lt;Script&gt; &quot;Quote&quot; Ltd/);
  assert.doesNotMatch(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1], /</);
  assert.doesNotMatch(posterSvg(d), /<Script>/);
  assert.deepEqual(wrapWords("Very Long Company Name Private Limited Holdings", 16, 2), ["Very Long", "Company Name…"]);
});

test("sitemap-stories.xml: adds, updates lastmod, keeps other stories, sorted, no duplicates", () => {
  const first = upsertStoriesSitemap("", { loc: "https://ipoweb.in/web-stories/zeta", lastmod: "2026-12-24T17:30:00+05:30" });
  assert.match(first, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  const second = upsertStoriesSitemap(first, { loc: "https://ipoweb.in/web-stories/alpha", lastmod: "2026-12-25T10:00:00+05:30" });
  const updated = upsertStoriesSitemap(second, { loc: "https://ipoweb.in/web-stories/zeta", lastmod: "2026-12-26T09:00:00+05:30" });
  assert.deepEqual([...updated.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]), ["https://ipoweb.in/web-stories/alpha", "https://ipoweb.in/web-stories/zeta"]);
  assert.match(updated, /zeta<\/loc><lastmod>2026-12-26T03:30:00\.000Z<\/lastmod>/);
  assert.equal(upsertStoriesSitemap(updated, { loc: "https://ipoweb.in/web-stories/zeta", lastmod: "2026-12-26T09:00:00+05:30" }), updated, "idempotent");
});

test("generator writes index.html, 6 × 1080×1920 WebP slides, a 960×1280 JPG poster and the sitemap; rejects bad input", async () => {
  const out = mkdtempSync(join(tmpdir(), "ipoweb-stories-"));
  try {
    const files = await generateStory(example(), out);
    const dir = join(out, "web-stories", "example-tech-limited");
    for (let n = 1; n <= 6; n++) {
      const meta = await sharp(join(dir, `slide-${n}.webp`)).metadata();
      assert.deepEqual([meta.format, meta.width, meta.height], ["webp", 1080, 1920]);
    }
    const poster = await sharp(join(dir, "poster.jpg")).metadata();
    assert.deepEqual([poster.format, poster.width, poster.height], ["jpeg", 960, 1280]);
    assert.equal(readFileSync(join(dir, "index.html"), "utf8"), renderStoryHtml(example()));
    assert.match(readFileSync(join(out, "sitemap-stories.xml"), "utf8"), /<loc>https:\/\/ipoweb\.in\/web-stories\/example-tech-limited<\/loc>/);
    assert.equal(files.length, 9);
    await assert.rejects(generateStory({ ...example(), slug: "../escape" }, out), /Invalid story input/);
    assert.equal(existsSync(join(out, "escape")), false, "invalid slug never touches the file system");
    assert.doesNotMatch(slideSvg(1, example()), / \/ 6</, "no page counter under AMP's own controls");
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

// ---- Production readiness (fonts, layout, honest timestamps, publishing guards) ----

test("bundled fonts cover ₹, English and Hindi; uncovered characters (≈, emoji) are reported", async () => {
  const { uncoveredCharacters, FONT_DIR } = await import("../scripts/web-stories/fonts.mjs");
  assert.deepEqual(uncoveredCharacters("₹14,553 · +₹45 − 0.0% “IPO” … Anjali Labtech Limited श्री गणेश इंफ्रास्ट्रक्चर लिमिटेड आज खुला"), []);
  assert.deepEqual(uncoveredCharacters("≈ 📈"), ["≈", "📈"]);
  for (const f of ["NotoSans-Bold.ttf", "NotoSans-ExtraBold.ttf", "NotoSans-SemiBold.ttf", "NotoSansDevanagari-Bold.ttf", "NotoSansDevanagari-ExtraBold.ttf", "NotoSansDevanagari-SemiBold.ttf", "OFL-NotoSans.txt", "OFL-NotoSansDevanagari.txt"]) assert.ok(existsSync(join(FONT_DIR, f)), `${f} bundled`);
  const html = renderStoryHtml(example());
  assert.match(html, /<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/css2\?family=Noto\+Sans:wght@400;600;700;800&family=Noto\+Sans\+Devanagari:wght@400;600;700;800&display=swap">/);
  assert.doesNotMatch(slideSvg(1, example()), /<text/, "slide art carries no baked-in text");
  assert.match(posterSvg(example()), /font-family="'Noto Sans', 'Noto Sans Devanagari', sans-serif"/);
});

test("generator refuses text the fonts cannot draw and never writes the fictional example into public/", async () => {
  const out = mkdtempSync(join(tmpdir(), "ipoweb-stories-"));
  try {
    await assert.rejects(generateStory({ ...example(), slug: "emoji-ltd", name: "Rocket 🚀 Ltd" }, out), /not covered by the bundled fonts: "🚀" \(U\+1F680\)/);
    await assert.rejects(generateStory(example(), join(process.cwd(), "public")), /Stories are published from Admin → Web Stories/);
    assert.equal(existsSync(join(process.cwd(), "public", "web-stories", "example-tech-limited")), false);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("layout: every page fits phones (360–430 px wide) and the desktop panel, also with an 88-character name", async () => {
  const { checkStoryLayout, LAYOUT } = await import("../scripts/web-stories/layout-check.mjs");
  for (const name of ["Example Tech Limited", "Shree Venkateshwara Precision Engineering and Infrastructure Development Corporation Ltd", "श्री गणेश इंफ्रास्ट्रक्चर एंड प्रोजेक्ट्स लिमिटेड"]) {
    const failed = (await checkStoryLayout({ ...example(), name })).filter((r) => !r.ok);
    assert.deepEqual(failed, [], `${name}: all pages fit`);
  }
  // The check mirrors the story CSS.
  const css = renderStoryHtml(example()).match(/<style amp-custom>([\s\S]*?)<\/style>/)![1];
  assert.match(css, new RegExp(`\\.layer\\{padding:${LAYOUT.padTopVh}vh ${LAYOUT.padSideVw}vw ${LAYOUT.padBottomVh}vh;align-content:start;gap:${LAYOUT.gapVh}vh\\}`));
  for (const [selector, style] of [["h1", "h1"], ["h2", "h2"], ["p", "p"], [".big", "big"], [".note", "note"], [".kicker", "kicker"]] as const) {
    assert.match(css, new RegExp(`(^|\\n|\\})${selector.replace(".", "\\.")}\\{[^}]*font-size:${LAYOUT.styles[style].vh}vh`), `${selector} size in sync`);
    if (LAYOUT.styles[style].lh) assert.match(css, new RegExp(`(^|\\n|\\})${selector.replace(".", "\\.")}\\{[^}]*line-height:${LAYOUT.styles[style].lh}[;}]`), `${selector} line-height in sync`);
  }
  assert.match(css, new RegExp(`\\.h1-m\\{font-size:${LAYOUT.styles["h1-m"].vh}vh\\}\\.h1-s\\{font-size:${LAYOUT.styles["h1-s"].vh}vh\\}`));
  assert.match(css, /h1,h2,p,dt\{overflow-wrap:anywhere\}/, "long words wrap instead of being clipped");
  assert.match(css, /\.row dd\{[^}]*white-space:nowrap;flex-shrink:0\}/, "figures never break inside a number");
});

test("timestamps: date-only GMP and unrecorded subscription time are shown without inventing a time", () => {
  const d = { ...example(), gmp: { value: 0, as_of: "2026-12-16" }, subscription_total: { times: 1.1, as_of: null } };
  assert.deepEqual(validateStoryInput(d), []);
  const t = text(renderStoryHtml(d));
  assert.match(t, /GMP Unofficial ₹0 No premium over the upper price band \(estimated, unofficial\) GMP as of 16 Dec 2026 Total subscription 1\.10x Update time not recorded/);
  
  assert.match(text(renderStoryHtml({ ...example(), gmp: { value: -12, as_of: "2026-12-24T11:00:00+05:30" } })), /−₹12 About −2\.2% below the upper price band/);
  assert.match(validateStoryInput({ ...example(), gmp: { value: 5, as_of: null } }).join(" "), /gmp: .*required/, "GMP always needs its recorded time or date");
});

test("robots.txt declares the Web Stories sitemap route (published stories only, valid when empty)", async () => {
  const { default: robots, STORIES_SITEMAP_URL } = await import("../app/robots");
  assert.equal(STORIES_SITEMAP_URL, "https://ipoweb.in/web-stories/sitemap.xml");
  assert.ok((robots().sitemap as string[]).includes(STORIES_SITEMAP_URL));
});

// ---- --preview mode (local testing only) ----

test("preview: only the 6 slide images and the poster use local paths; everything else is identical; production unchanged", async () => {
  const { PREVIEW_MARKER } = await import("../scripts/web-stories/story.mjs");
  const d = example();
  const production = renderStoryHtml(d);
  assert.equal(renderStoryHtml(d, { preview: false }), production, "explicit preview:false = default production output");
  const preview = renderStoryHtml(d, { preview: true });
  const changed = (a: string, b: string) => a.split("\n").filter((l) => !b.split("\n").includes(l));
  const removed = changed(production, preview), added = changed(preview, production);
  assert.equal(removed.length, 8, "robots line, amp-story line (poster) and 6 slide lines");
  assert.deepEqual(added.filter((l) => l.startsWith("<meta")), [PREVIEW_MARKER, '<meta name="robots" content="noindex, nofollow">']);
  for (let n = 1; n <= 6; n++) {
    assert.ok(preview.includes(`<amp-img src="/web-stories/example-tech-limited/slide-${n}.webp" layout="fill" alt="">`));
    assert.ok(production.includes(`<amp-img src="https://ipoweb.in/web-stories/example-tech-limited/slide-${n}.webp" layout="fill" alt="">`));
  }
  assert.match(preview, /poster-portrait-src="\/web-stories\/example-tech-limited\/poster\.jpg"/);
  assert.match(production, /poster-portrait-src="https:\/\/ipoweb\.in\/web-stories\/example-tech-limited\/poster\.jpg"/);
  for (const re of [/<link rel="canonical" href="[^"]+">/, /<meta property="og:image" content="[^"]+">/, /<script type="application\/ld\+json">[\s\S]*?<\/script>/, /publisher-logo-src="[^"]+"/]) {
    assert.equal(preview.match(re)![0], production.match(re)![0], `${re} identical`);
  }
  assert.equal(text(preview.replace(/<head>[\s\S]*<\/head>/, "")), text(production.replace(/<head>[\s\S]*<\/head>/, "")), "same visible text and links");
  assert.doesNotMatch(production, /ipoweb-story-mode/);
});

test("preview never touches the sitemap or the page registry; test inputs can only be generated as previews", async () => {
  const { EXAMPLE_SLUGS } = await import("../scripts/web-stories/generate.mjs");
  const out = mkdtempSync(join(tmpdir(), "ipoweb-preview-"));
  try {
    const manifestPath = join(out, "web-stories.json");
    const files = await generateStory({ ...example(), slug: "preview-check-ltd", name: "Preview Check Ltd" }, out, { preview: true, manifestPath });
    assert.equal(existsSync(join(out, "sitemap-stories.xml")), false, "no sitemap entry");
    assert.equal(existsSync(manifestPath), false, "no registry entry even when a manifest path is given");
    assert.equal(files.length, 8, "index.html, 6 slides, poster only");
    assert.match(readFileSync(join(out, "web-stories", "preview-check-ltd", "index.html"), "utf8"), /ipoweb-story-mode" content="preview"[\s\S]*noindex, nofollow/);
    for (const slug of ["example-tech-limited", "ipoweb-local-test-limited"]) assert.ok(EXAMPLE_SLUGS.has(slug), `${slug} is a test slug`);
    const testInput = JSON.parse(readFileSync("scripts/web-stories/examples/local-visual-test-ipo.json", "utf8"));
    await assert.rejects(generateStory(testInput, join(process.cwd(), "public")), /Stories are published from Admin → Web Stories/, "no story can be published into public/ by the CLI");
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
