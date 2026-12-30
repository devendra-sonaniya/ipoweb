import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyNewsFields, parseNewsFields } from "@/lib/marketNews/schema";
import { fromFields, toInput } from "@/app/admin/market-news/_components/newsForm";
import { orderRelatedIpos } from "@/lib/relatedIposView";
import { RelatedIPOs } from "@/app/market-news/_components/RelatedIPOs";
import { IPONews } from "@/app/ipo/[slug]/IPONews";
import { filterIpoOptions, toIpoOptions } from "@/app/admin/market-news/_components/RelatedIposPicker";

const A = "64b7f0c2a1b2c3d4e5f60718", B = "64b7f0c2a1b2c3d4e5f60719", C = "64b7f0c2a1b2c3d4e5f6071a";
const base = () => ({ ...emptyNewsFields(), title: "PhonePe IPO update" });

test("schema: Related IPOs are optional, default to [] (old records), lowercased, de-duplicated", () => {
  const { relatedIpoIds: _omit, ...old } = base(); void _omit;
  const parsed = parseNewsFields(old);
  assert.ok(parsed.fields);
  assert.deepEqual(parsed.fields!.relatedIpoIds, [], "older article without the field");
  const ids = parseNewsFields({ ...base(), relatedIpoIds: [A, A.toUpperCase(), ` ${B} `] });
  assert.deepEqual(ids.fields!.relatedIpoIds, [A, B]);
});

test("schema: invalid ids and more than 10 IPOs are rejected with a field message", () => {
  const bad = parseNewsFields({ ...base(), relatedIpoIds: ["not-an-id"] });
  assert.equal(bad.fields, null);
  assert.equal(bad.issues[0].field, "relatedIpoIds.0");
  const many = parseNewsFields({ ...base(), relatedIpoIds: Array.from({ length: 11 }, (_, i) => `64b7f0c2a1b2c3d4e5f607${(16 + i).toString(16).padStart(2, "0")}`) });
  assert.equal(many.fields, null);
  assert.match(many.issues[0].message, /at most 10/);
});

test("editor form: old articles open with no IPOs; selected ids round-trip to the save payload", () => {
  const { relatedIpoIds: _omit, ...old } = base(); void _omit;
  const state = fromFields(old as never);
  assert.deepEqual(state.relatedIpoIds, []);
  const { input, issues } = toInput({ ...state, relatedIpoIds: [B, A] });
  assert.deepEqual(issues, []);
  assert.deepEqual(input.relatedIpoIds, [B, A], "order kept as selected");
  assert.deepEqual(parseNewsFields(input).fields!.relatedIpoIds, [B, A]);
});

test("picker: IPO options from the existing IPO list API, name search, selected IPOs not offered again", () => {
  const options = toIpoOptions([{ id: B, name: "Zeta Ltd", type: "SME" }, { id: A, name: "Alpha Tech", type: "MAINBOARD" }, { id: "bad", name: "No Id" }, { id: C, name: "  " }, null]);
  assert.deepEqual(options.map((o) => o.name), ["Alpha Tech", "Zeta Ltd"], "invalid records skipped, sorted by name");
  assert.deepEqual(filterIpoOptions(options, "ALPHA", []).map((o) => o.id), [A], "case-insensitive");
  assert.deepEqual(filterIpoOptions(options, "a", [A]).map((o) => o.id), [B], "already selected excluded");
  assert.deepEqual(filterIpoOptions(options, "  ", []), [], "no suggestions without a query");
  assert.deepEqual(toIpoOptions({ message: "error" }), []);
});

test("related IPO lookup: selected order kept; deleted IPOs, records without slug and duplicates dropped; no query for invalid ids", () => {
  const records = [
    { _id: B, name: "Zeta Ltd", slug: "zeta-ltd", type: "SME" },
    { _id: A, name: "Alpha Tech", slug: "alpha-tech", type: "MAINBOARD" },
    { _id: C, name: "No Slug Ltd", slug: "" },
  ];
  assert.deepEqual(orderRelatedIpos([A, "64b7f0c2a1b2c3d4e5f60799", B, A, C], records).map((r) => r.slug), ["alpha-tech", "zeta-ltd"]);
  const server = fs.readFileSync("lib/relatedIpos.ts", "utf8");
  assert.match(server, /const valid = \[\.\.\.new Set\(\(ids \?\? \[\]\)\.filter\(\(id\) => VALID_IPO_ID\.test\(id\)\)\)\]\.slice\(0, 10\);\n  if \(!valid\.length\) return \[\];/, "old articles and invalid ids: no database query");
  assert.match(server, /projection: \{ _id: 1, name: 1, slug: 1, type: 1 \}/, "read only, minimal fields");
});

test("news article: Related IPOs section links to IPO detail pages; hidden when none", () => {
  assert.equal(renderToStaticMarkup(<RelatedIPOs ipos={[]} />), "");
  const html = renderToStaticMarkup(<RelatedIPOs ipos={[{ id: A, name: "Alpha Tech", slug: "alpha-tech", type: "MAINBOARD" }, { id: B, name: "Zeta Ltd", slug: "zeta-ltd", type: "NSE SME" }]} />);
  assert.match(html, /<h2 id="related-ipos"[^>]*>Related IPOs<\/h2>/);
  assert.match(html, /href="\/ipo\/alpha-tech"[^>]*>Alpha Tech IPO <span[^>]*>Mainboard IPO<\/span>/);
  assert.match(html, /href="\/ipo\/zeta-ltd"[^>]*>Zeta Ltd IPO <span[^>]*>SME IPO<\/span>/);
});

test("IPO page: linked published news listed with dates and article links; hidden when none", () => {
  assert.equal(renderToStaticMarkup(<IPONews ipoName="Alpha Tech" items={[]} />), "");
  const item = { slug: "alpha-tech-ipo-opens", title: "Alpha Tech IPO opens today", publishedAt: "2026-12-22T06:00:00.000Z" } as never;
  const html = renderToStaticMarkup(<IPONews ipoName="Alpha Tech" items={[item]} />);
  assert.match(html, /<h2 id="ipo-news"[^>]*>Alpha Tech IPO News<\/h2>/);
  assert.match(html, /href="\/market-news\/alpha-tech-ipo-opens"[^>]*>Alpha Tech IPO opens today<\/a>/);
  assert.match(html, /<time dateTime="2026-12-22T06:00:00.000Z">22 Dec 2026<\/time>/);
});

test("public queries read published news only; pages wired without changing SEO metadata or schema", () => {
  const repo = fs.readFileSync("lib/marketNews/repository.ts", "utf8");
  assert.match(repo, /getPublishedNewsForIpo = cached\(async \(ipoId: string, limit: number = 5\)[\s\S]*?collection\.find\(\{ \.\.\.PUBLISHED, relatedIpoIds: ipoId \}/, "drafts, archived and unpublished never match");
  assert.match(repo, /const PUBLISHED = \{ status: "published" as const \};/);
  assert.match(repo, /relatedIpoIds: rest\.relatedIpoIds \?\? \[\]/, "older documents normalised on read");
  const news = fs.readFileSync("app/market-news/[slug]/page.tsx", "utf8");
  assert.match(news, /const article = await getPublishedNewsBySlug\(\(await params\)\.slug\);\n  if \(!article\) notFound\(\);/, "only published articles render");
  assert.match(news, /getRelatedIposByIds\(article\.relatedIpoIds\)\.catch/);
  assert.match(news, /aside=\{<><RelatedIPOs ipos=\{relatedIpos\} \/><ShareLinks/);
  assert.match(news, /buildNewsArticleJsonLd\(article, \{ url: SITE_URL, name: SITE_NAME, logo: absoluteUrl\("\/icon\.jpg"\), articleUrl: url \}\)/, "NewsArticle schema unchanged");
  const ipo = fs.readFileSync("app/ipo/[slug]/page.tsx", "utf8");
  assert.match(ipo, /getPublishedNewsForIpo\(String\(lookup\.ipo\._id\), 5\)\.catch/);
  assert.match(ipo, /<IPONews ipoName=\{ipo\.name\} items=\{ipoNews\} \/>/);
});
