import { test } from "node:test";
import assert from "node:assert/strict";
import { parseChatGPTNews } from "@/lib/marketNews/parser";
import { newsRequirementIssues, parseNewsFields, sanitizeText, mentionsUnofficialData, slugifyNews } from "@/lib/marketNews/schema";
import { resolveNewsCategory } from "@/lib/marketNews/categories";
import { isOwnNewsImageURL, signCloudinaryParams } from "@/lib/marketNews/cloudinary";

const PACKAGE = `Here is your news:
[IPOWEB NEWS]

HEADLINE:
**Acme Tech IPO: सब्सक्रिप्शन के पहले दिन 2.4x बुक**

CATEGORY:
IPO News

SUMMARY:
Acme Tech IPO was subscribed 2.4 times on day one, according to NSE data.

TAGS:
IPO, Stock Market, #AcmeTech, IPO

SEO TITLE:
Acme Tech IPO Day 1 Subscription Status

SEO DESCRIPTION:
Acme Tech IPO day 1 subscription status from NSE.

ARTICLE:
Acme Tech का IPO पहले दिन 2.4 गुना सब्सक्राइब हुआ।

Summary: this line belongs to the article and must not start a new section.

- Retail: 3.1x
- NII: 1.2x

KEY HIGHLIGHTS:
- Subscribed 2.4x on day one
* Retail portion 3.1x
1. Issue closes on Friday

SOURCE NAME:
NSE India

SOURCE URL:
[NSE](https://www.nseindia.com/market-data/all-upcoming-issues-ipo)

IMAGE ALT:
Acme Tech IPO subscription graphic

[/IPOWEB NEWS]
Thanks!`;

test("parser extracts every field from a ChatGPT package, preserving Hindi", () => {
  const { fields, errors, warnings, found } = parseChatGPTNews(PACKAGE);
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
  assert.equal(found.length, 11);
  assert.equal(fields.title, "Acme Tech IPO: सब्सक्रिप्शन के पहले दिन 2.4x बुक");
  assert.equal(fields.category, "ipo-news");
  assert.deepEqual(fields.tags, ["IPO", "Stock Market", "AcmeTech"]);
  assert.deepEqual(fields.highlights, ["Subscribed 2.4x on day one", "Retail portion 3.1x", "Issue closes on Friday"]);
  assert.equal(fields.sourceUrl, "https://www.nseindia.com/market-data/all-upcoming-issues-ipo");
  assert.equal(fields.featuredImage.alt, "Acme Tech IPO subscription graphic");
  assert.match(fields.content, /^Acme Tech का IPO/);
  assert.match(fields.content, /Summary: this line belongs to the article/);
  assert.match(fields.content, /- NII: 1\.2x$/);
  assert.equal(fields.summary, "Acme Tech IPO was subscribed 2.4 times on day one, according to NSE data.");
});

test("parser tolerates markdown-bold labels and inline values", () => {
  const { fields, errors } = parseChatGPTNews("[IPOWEB NEWS]\n**HEADLINE:** Market closes higher\n## CATEGORY: stock market\n**SUMMARY:**\nNifty ended higher today.\n[/IPOWEB NEWS]");
  assert.equal(fields.title, "Market closes higher");
  assert.equal(fields.category, "stock-market");
  assert.equal(fields.summary, "Nifty ended higher today.");
  assert.ok(errors.some((e) => e.message === "ARTICLE is missing."));
});

test("parser reports missing sections, unknown category and missing markers", () => {
  const result = parseChatGPTNews("HEADLINE:\nSomething\nCATEGORY:\nCrypto Gossip");
  assert.ok(result.errors.some((e) => e.field === "category" && /Unknown category/.test(e.message)));
  for (const label of ["SUMMARY", "ARTICLE", "SOURCE NAME", "SOURCE URL", "IMAGE ALT"]) {
    assert.ok(result.errors.some((e) => e.message === `${label} is missing.`), label);
  }
  assert.ok(result.warnings.some((w) => w.includes("start marker")));
  assert.ok(result.warnings.includes("TAGS is missing."));
});

test("IPOWEB Analysis does not require a source", () => {
  const { errors } = parseChatGPTNews("[IPOWEB NEWS]\nHEADLINE:\nOur view\nCATEGORY:\nIPOWEB Analysis\nSUMMARY:\nx\nARTICLE:\ny\nIMAGE ALT:\nz\n[/IPOWEB NEWS]");
  assert.deepEqual(errors, []);
});

test("schema sanitizes HTML and control characters but keeps Unicode", () => {
  assert.equal(sanitizeText("<script>alert(1)</script>नमस्ते <b>IPO</b>\u0007 P/E < 20"), "alert(1)नमस्ते IPO P/E < 20");
  const parsed = parseNewsFields({ ...parseChatGPTNews(PACKAGE).fields, title: "<img src=x onerror=alert(1)>Safe title" });
  assert.ok(parsed.fields);
  assert.equal(parsed.fields.title, "Safe title");
});

test("schema rejects unsafe URLs, bad slugs and bad related links", () => {
  const base = parseChatGPTNews(PACKAGE).fields;
  const bad = parseNewsFields({ ...base, sourceUrl: "javascript:alert(1)", slug: "Bad Slug", relatedLinks: [{ label: "x", url: "//evil.com" }] });
  assert.equal(bad.fields, null);
  const fields = bad.issues.map((i) => i.field);
  assert.ok(fields.includes("sourceUrl") && fields.includes("slug") && fields.includes("relatedLinks.0.url"));
  assert.equal(parseNewsFields({ ...base, slug: "category" }).fields, null, "reserved slug");
  assert.ok(parseNewsFields({ ...base, relatedLinks: [{ label: "Acme IPO", url: "/ipo/acme-tech" }] }).fields);
});

test("publishing requires an uploaded image and complete fields; drafts need only a headline", () => {
  const fields = parseNewsFields(parseChatGPTNews(PACKAGE).fields).fields!;
  assert.deepEqual(newsRequirementIssues(fields, "draft"), []);
  assert.deepEqual(newsRequirementIssues(fields, "publish").map((i) => i.field), ["featuredImage.url"]);
  const withImage = { ...fields, featuredImage: { ...fields.featuredImage, url: "https://res.cloudinary.com/demo/image/upload/v1/ipoweb/market-news/a.jpg" } };
  assert.deepEqual(newsRequirementIssues(withImage, "publish"), []);
  assert.ok(newsRequirementIssues({ ...withImage, title: "" }, "draft").length);
});

test("helpers: categories, slugs and GMP detection", () => {
  assert.equal(resolveNewsCategory("IPO news"), "ipo-news");
  assert.equal(resolveNewsCategory("IPOWEB-Analysis"), "ipoweb-analysis");
  assert.equal(resolveNewsCategory("Nope"), null);
  assert.equal(slugifyNews("Acme Tech IPO: सब्सक्रिप्शन 2.4x"), "acme-tech-ipo-2-4x");
  assert.equal(slugifyNews("सिर्फ हिंदी"), "");
  assert.ok(mentionsUnofficialData("Acme IPO GMP rises"));
  assert.ok(!mentionsUnofficialData("Acme IPO subscription"));
});

test("Cloudinary signing matches the documented algorithm and URL ownership is enforced", () => {
  // Example from Cloudinary's signature documentation.
  assert.equal(
    signCloudinaryParams({ eager: "w_400,h_300,c_pad|w_260,h_200,c_crop", public_id: "sample_image", timestamp: 1315060510 }, "abcd"),
    "bfd09f95f331f558cbd1320e67aa8d488770583e",
  );
  assert.ok(isOwnNewsImageURL("https://res.cloudinary.com/demo/image/upload/v1/ipoweb/market-news/a.jpg", "demo"));
  assert.ok(!isOwnNewsImageURL("https://res.cloudinary.com/other/image/upload/v1/ipoweb/market-news/a.jpg", "demo"));
  assert.ok(!isOwnNewsImageURL("https://evil.com/demo/image/upload/ipoweb/market-news/a.jpg", "demo"));
  assert.ok(!isOwnNewsImageURL("https://res.cloudinary.com/demo/image/upload/v1/other/a.jpg", "demo"));
});

test("upload signature signs exactly the params sent to Cloudinary and never exposes the secret", async () => {
  const { createHash } = await import("node:crypto");
  const { createUploadSignature } = await import("@/lib/marketNews/cloudinary");
  const saved = { ...process.env };
  Object.assign(process.env, { CLOUDINARY_CLOUD_NAME: "demo", CLOUDINARY_API_KEY: "123456789012345", CLOUDINARY_API_SECRET: " test-secret-value \n" });
  try {
    const signed = createUploadSignature(1795027036_000);
    // Cloudinary's reported "String to sign" for this request.
    const stringToSign = "allowed_formats=jpg,jpeg,png,webp&folder=ipoweb/market-news&timestamp=1795027036";
    assert.equal(signed.signature, createHash("sha1").update(stringToSign + "test-secret-value").digest("hex"));
    assert.equal(signed.uploadUrl, "https://api.cloudinary.com/v1_1/demo/image/upload");
    // The browser form sends these signed fields plus file/api_key/signature (excluded from signing by Cloudinary).
    const sent = { allowed_formats: signed.allowed_formats, folder: signed.folder, timestamp: signed.timestamp };
    assert.equal(signCloudinaryParams(sent, "test-secret-value"), signed.signature);
    assert.ok(!JSON.stringify(signed).includes("test-secret-value"), "secret must not be returned");
  } finally {
    for (const key of ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"]) {
      if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
    }
  }
});

test("admin routes reject missing or wrong credentials before touching the database", async () => {
  process.env.ADMIN_API_KEY = "test-admin-key-0123456789";
  const list = await import("@/app/api/admin/market-news/route");
  const item = await import("@/app/api/admin/market-news/[id]/route");
  const upload = await import("@/app/api/admin/market-news/upload/route");
  const ctx = { params: Promise.resolve({ id: "000000000000000000000000" }) };
  const req = (method: string, auth?: string) => new Request("http://localhost/api/admin/market-news", {
    method, headers: { "content-type": "application/json", ...(auth ? { authorization: auth } : {}) },
    body: method === "GET" || method === "DELETE" ? undefined : JSON.stringify({ intent: "publish", fields: {} }),
  });
  const responses = await Promise.all([
    list.GET(req("GET")), list.POST(req("POST", "Bearer wrong-key-0000000000000")),
    item.GET(req("GET"), ctx), item.PUT(req("PUT"), ctx), item.PATCH(req("PATCH", "Bearer nope"), ctx), item.DELETE(req("DELETE"), ctx),
    upload.POST(req("POST")),
  ]);
  assert.deepEqual(responses.map((r) => r.status), [401, 401, 401, 401, 401, 401, 401]);
});
