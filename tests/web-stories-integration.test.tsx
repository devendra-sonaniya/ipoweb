import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { latestWebStories, publishedWebStories, webStoriesForIpoSlugs, webStoryForIpo, type WebStory } from "@/lib/webStories";
import { IPOWebStory, LatestWebStories, WebStoryCard } from "@/app/components/WebStoryCard";
import { hasUnread, StoriesLauncher } from "@/app/components/StoriesLauncher";

const POSTER = (slug: string) => `https://res.cloudinary.com/kmrozctf/image/upload/v1/ipoweb/web-stories/posters/${slug}-1.jpg`;
const story = (slug: string, ipoId: string, updatedAt: string, extra: Partial<WebStory> = {}): WebStory => ({
  slug, ipoId, ipoSlug: slug, name: slug.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" "), category: "MAINBOARD",
  url: `/web-stories/${slug}`, poster: POSTER(slug), publishedAt: updatedAt, updatedAt, ...extra,
});
const A = "64b7f0c2a1b2c3d4e5f60718", B = "64b7f0c2a1b2c3d4e5f60719";

test("only valid published stories are shown: fictional, malformed, foreign-poster and duplicate entries dropped", () => {
  const list = [
    story("anjali-labtech-limited", A, "2026-12-28T10:21:43.688Z"),
    story("veritas-finance", B, "2026-12-16T17:07:05.011Z", { category: "SME" }),
    story("example-tech-limited", A, "2026-12-30T00:00:00.000Z"),
    story("ipoweb-local-test-limited", A, "2026-12-30T00:00:00.000Z"),
    { ...story("bad-url", A, "2026-12-20T00:00:00.000Z"), url: "https://evil.example/x" },
    { ...story("bad-poster", A, "2026-12-20T00:00:00.000Z"), poster: "https://evil.example/p.jpg" },
    { ...story("bad-ipo", A, "2026-12-20T00:00:00.000Z"), ipoId: "not-an-id" },
    story("anjali-labtech-limited", A, "2026-12-01T00:00:00.000Z"),
    null, "x",
  ];
  assert.deepEqual(publishedWebStories(list).map((s) => s.slug), ["anjali-labtech-limited", "veritas-finance"]);
  assert.deepEqual(latestWebStories(1, list).map((s) => s.slug), ["anjali-labtech-limited"]);
  assert.deepEqual(publishedWebStories({ not: "a list" }), []);
});

test("IPO-to-story mapping uses the IPO record id: a page never shows another IPO's story", () => {
  const list = [story("anjali-labtech-limited", A, "2026-12-28T10:21:43.688Z"), story("veritas-finance", B, "2026-12-16T17:07:05.011Z")];
  assert.equal(webStoryForIpo(A, list)?.slug, "anjali-labtech-limited");
  assert.equal(webStoryForIpo(B, list)?.slug, "veritas-finance");
  assert.equal(webStoryForIpo("64b7f0c2a1b2c3d4e5f607ff", list), null);
  assert.deepEqual(webStoriesForIpoSlugs(["veritas-finance", "unknown"], list).map((s) => s.slug), ["veritas-finance"], "Upcoming page: only its IPOs");
});

test("story card: poster, IPO name in category colour, category, publication date and Web Story marker", () => {
  const html = renderToStaticMarkup(<WebStoryCard story={story("veritas-finance", B, "2026-12-16T17:07:05.011Z", { name: "Veritas Finance", category: "SME" })} />);
  assert.match(html, /<a href="\/web-stories\/veritas-finance"[^>]*aria-label="Veritas Finance IPO Web Story, published 16 Dec 2026"/);
  assert.match(html, /alt="Veritas Finance IPO Web Story poster"/);
  assert.match(html, />▶ Web Story</);
  assert.match(html, /text-yellow-400[^"]*">Veritas Finance IPO<\/span>/, "SME colour");
  assert.match(html, /SME IPO · <time dateTime="2026-12-16T17:07:05.011Z">16 Dec 2026<\/time>/);
  assert.match(renderToStaticMarkup(<WebStoryCard story={story("anjali-labtech-limited", A, "2026-12-28T10:21:43.688Z")} tone="light" />), /text-sky-700/, "light variant for Market News");
});

test("empty states: no published story → IPO section, rows and launcher render nothing", () => {
  assert.equal(renderToStaticMarkup(<IPOWebStory stories={[]} ipoName="Anjali Labtech Limited" />), "");
  assert.equal(renderToStaticMarkup(<LatestWebStories stories={[]} />), "");
  assert.equal(renderToStaticMarkup(<StoriesLauncher stories={[]} showEmptyState={false} />), "", "production: no icon without published stories");
  const empty = renderToStaticMarkup(<StoriesLauncher stories={[]} showEmptyState />);
  assert.match(empty, /aria-label="IPOWEB Stories: no published stories yet"/, "development: clear empty state, no fake stories");
  assert.doesNotMatch(empty, /amp-story-player|web-stories\//);
  const row = renderToStaticMarkup(<LatestWebStories stories={[story("anjali-labtech-limited", A, "2026-12-28T10:21:43.688Z")]} />);
  assert.match(row, /<h2 id="latest-web-stories"[^>]*>Latest Web Stories<\/h2>/);
});

test("header Stories button: visible with published stories, accessible label and tooltip, unread from this device only", () => {
  const html = renderToStaticMarkup(<StoriesLauncher stories={[story("anjali-labtech-limited", A, "2026-12-28T10:21:43.688Z"), story("veritas-finance", B, "2026-12-16T17:07:05.011Z")]} />);
  assert.match(html, /aria-haspopup="dialog" aria-label="Open IPOWEB Stories \(2 stories\)" title="IPOWEB Stories"/, "server render: no unread claim before the browser checks");
  assert.match(html, />Stories<\/span>/, "label where space permits");
  assert.match(html, /max-sm:hidden">Stories/, "icon-only on small phones");
  assert.doesNotMatch(html, /position:fixed|fixed z-40/, "no floating launcher any more");
  assert.equal(hasUnread([{ slug: "a" }, { slug: "b" }], new Set(["a"])), true);
  assert.equal(hasUnread([{ slug: "a" }], new Set(["a"])), false);
  const src = readFileSync("app/components/StoriesLauncher.tsx", "utf8");
  assert.match(src, /https:\/\/cdn\.ampproject\.org\/amp-story-player-v0\.js/, "official AMP story player");
  assert.match(src, /<a key=\{s\.slug\} href=\{s\.url\}>/, "viewer plays the published AMP pages (no second copy of the content)");
  for (const key of ["Escape", "ArrowRight", "ArrowLeft"]) assert.ok(src.includes(`e.key === "${key}"`), `keyboard: ${key}`);
  for (const label of ["Close stories", "Previous story", "Next story"]) assert.ok(src.includes(`aria-label="${label}"`), label);
  assert.match(src, /createPortal\(/, "viewer is portalled to <body> (the header's backdrop-filter would trap a fixed overlay)");
  assert.match(src, /controls: \[\{ name: "close", position: "start" \}\]/, "phones: the player's own close control, clear of the story's share button");
  assert.match(src, /"amp-story-player-close"/, "player close event closes the viewer");
  assert.match(src, /aria-label="Close stories" className="[^"]*max-md:hidden"/, "own × only on tablet/desktop");
  assert.doesNotMatch(src, /autoplay: false/, "no paused player (it would hide the story's link-out button)");
});

test("Contact icon unchanged; Stories sits immediately to its right with its own handler", () => {
  const home = readFileSync("app/HomeClient.tsx", "utf8").replace(/\r\n/g, "\n");
  const contact = home.indexOf('<div ref={contactRef} className="relative">');
  assert.ok(contact > 0);
  assert.match(home.slice(contact, contact + 600), /onClick=\{\(\)=>toggleMenu\("contact"\)\}\s*aria-label=\{contactOpen \? "Close account and contact menu" : "Open account and contact menu"\}\s*aria-expanded=\{contactOpen\}\s*className="flex min-h-12 min-w-12 items-center justify-center rounded-full border border-slate-700 p-2 transition active:scale-95 hover:border-green-400 max-sm:!min-h-10 max-sm:min-w-10"\s*>\s*👤\s*<\/button>/, "Contact button, handler and styling exactly as before");
  const slot = home.indexOf("{slots?.headerStories}");
  assert.ok(slot > contact, "Stories after Contact");
  const between = home.slice(contact, slot);
  assert.equal((between.match(/<div\b/g) || []).length, (between.match(/<\/div>/g) || []).length, "Stories is outside the Contact block (not nested in it)");
  assert.match(home.slice(slot, slot + 80), /\{slots\?\.headerStories\}\s*<\/div>/, "last item of the header row (right corner)");
  assert.doesNotMatch(readFileSync("app/components/StoriesLauncher.tsx", "utf8"), /toggleMenu|contactRef|useHeaderMenus/, "separate component and click handler");
});

test("page integration: homepage row + header Stories button (homepage only), IPO detail by IPO id, Market News, Upcoming IPOs", () => {
  const home = readFileSync("app/page.tsx", "utf8");
  assert.match(home, /afterTable: <>\s*\{stories\.length \? <div[^>]*><LatestWebStories stories=\{latestWebStories\(10, stories\)\} \/><\/div> : null\}\s*<LatestIPONewsSection/, "row directly below the IPO table, before IPO news");
  assert.match(home, /headerStories: <StoriesLauncher key="header-stories" stories=\{latestWebStories\(20, stories\)\} \/>,/, "Stories button in the homepage header (keyed element: no React key warning)");
  assert.doesNotMatch(readFileSync("app/layout.tsx", "utf8"), /StoriesLauncher/, "launcher is not site-wide");
  assert.match(readFileSync("app/ipo/[slug]/page.tsx", "utf8"), /<IPOWebStory ipoName=\{ipo\.name\} stories=\{webStoriesForIpo\(String\(lookup\.ipo\._id\), await getPublishedStories\(\)\)\} \/>\s*<IPONews/);
  assert.match(readFileSync("app/market-news/(home)/page.tsx", "utf8"), /\{!q && page === 1 \? <div className="mt-8"><LatestWebStories stories=\{latestWebStories\(8, await getPublishedStories\(\)\)\} title="Web Stories" tone="light" \/><\/div> : null\}/);
  assert.match(readFileSync("app/upcoming-ipo/page.tsx", "utf8"), /webStoriesForIpoSlugs\(rows\.map\(\(r\) => r\.slug\), await getPublishedStories\(\)\)/);
  assert.match(readFileSync("lib/webStoryStore/publicStories.ts", "utf8"), /catch \(error\)[\s\S]*return \[\];/, "a database problem hides story sections instead of breaking pages");
});

// Publish safety (no test builds, obsolete sitemap or registry in the deploy): fixture tests in
// tests/publish-safety.test.ts; the real working tree is checked by `npm run check:publish-safety`.
