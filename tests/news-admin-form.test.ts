import { test } from "node:test";
import assert from "node:assert/strict";
import { applyUploadedImage, emptyFormState, mergeExtracted, removeImage, setImageAlt, toInput, validateForm, withoutIssuesFor, type FormState } from "@/app/admin/market-news/_components/newsForm";
import { parseChatGPTNews, NEWS_LABEL_FIELDS } from "@/lib/marketNews/parser";
import { newsRequirementIssues, parseNewsFields } from "@/lib/marketNews/schema";

const fieldsOf = (s: FormState, intent: "draft" | "publish" = "publish") => validateForm(s, intent).blocking.map((i) => i.field).sort();
const IMG = { url: "https://res.cloudinary.com/demo/image/upload/v1/ipoweb/market-news/a.jpg", publicId: "ipoweb/market-news/a", width: 1200, height: 675 };
const complete = (): FormState => ({
  ...emptyFormState(),
  title: "Acme IPO opens for subscription",
  category: "ipo-news",
  summary: "Acme's IPO opens today with a price band of ₹100-105.",
  content: "Acme Ltd's initial public offering opens today. The issue size is ₹500 crore and it closes on Friday.",
  sourceName: "NSE",
  sourceUrl: "https://www.nseindia.com/",
  image: { ...IMG, alt: "Acme IPO announcement" },
});

test("empty form → every required publish error, each on its own field", () => {
  assert.deepEqual(fieldsOf(emptyFormState()), ["category", "content", "featuredImage.alt", "featuredImage.url", "sourceName", "sourceUrl", "summary", "title"].sort());
});

test("filling fields clears exactly their own errors (trimmed lengths)", () => {
  let s = emptyFormState();
  s = { ...s, title: "   Hi   " };
  assert.ok(fieldsOf(s).includes("title"), "whitespace does not count");
  s = { ...s, title: "Acme IPO news" };
  assert.ok(!fieldsOf(s).includes("title"), "headline error cleared");
  s = { ...s, category: "ipo-news" };
  assert.ok(!fieldsOf(s).includes("category"), "category error cleared");
  s = { ...s, summary: "A summary that is long enough.", content: "x".repeat(60) };
  assert.ok(!fieldsOf(s).includes("summary") && !fieldsOf(s).includes("content"));
  s = applyUploadedImage(s, IMG);
  assert.ok(!fieldsOf(s).includes("featuredImage.url"), "image error cleared after upload");
  s = setImageAlt(s, "Acme banner");
  assert.ok(!fieldsOf(s).includes("featuredImage.alt"), "alt text error cleared");
  assert.deepEqual(fieldsOf(s), ["sourceName", "sourceUrl"], "only the source fields remain");
});

test("news needs source name and URL; IPOWEB Analysis does not", () => {
  const s = { ...complete(), sourceName: "", sourceUrl: "" };
  assert.deepEqual(fieldsOf(s), ["sourceName", "sourceUrl"]);
  assert.deepEqual(fieldsOf({ ...s, category: "ipoweb-analysis" }), []);
});

test("valid form → nothing blocking; the payload carries the latest edited values", () => {
  let s = complete();
  assert.deepEqual(fieldsOf(s), []);
  s = { ...s, title: "Acme IPO subscribed 12 times on day two" };
  const check = validateForm(s, "publish");
  assert.equal(check.blocking.length, 0);
  assert.equal(check.input.title, "Acme IPO subscribed 12 times on day two");
  assert.deepEqual(check.input.featuredImage, s.image);
});

test("image: upload failure or removal blocks publish; alt typed during an upload is kept", () => {
  const noImage = { ...complete(), image: { ...complete().image, url: "", publicId: "", width: 0, height: 0 } };
  assert.deepEqual(fieldsOf(noImage), ["featuredImage.url"], "no uploaded URL → blocked");
  // Admin types the alt text while the upload is still running, then the upload completes.
  const typing = setImageAlt({ ...noImage, image: { ...noImage.image, alt: "" } }, "Typed during upload");
  const done = applyUploadedImage(typing, IMG);
  assert.equal(done.image.alt, "Typed during upload", "verified upload does not overwrite newer alt text");
  assert.equal(done.image.url, IMG.url);
  assert.equal(removeImage(done).image.url, "");
  assert.equal(removeImage(done).image.alt, "Typed during upload");
});

test("draft needs only a headline", () => {
  assert.deepEqual(fieldsOf(emptyFormState(), "draft"), ["title"]);
  assert.deepEqual(fieldsOf({ ...emptyFormState(), title: "Draft headline" }, "draft"), []);
});

test("a malformed value does not hide the other required errors", () => {
  const s = { ...emptyFormState(), sourceUrl: "not a url" };
  const f = fieldsOf(s);
  assert.ok(f.includes("sourceUrl") && f.includes("title") && f.includes("summary"), JSON.stringify(f));
});

test("client and server validation agree (same schema and requirement rules)", () => {
  for (const s of [emptyFormState(), complete(), { ...complete(), category: "ipoweb-analysis", sourceName: "" }]) {
    const client = validateForm(s, "publish");
    const server = parseNewsFields(JSON.parse(JSON.stringify(toInput(s).input)));
    if (server.fields) assert.deepEqual(client.requirementIssues, newsRequirementIssues(server.fields, "publish"));
    else assert.deepEqual(client.schemaIssues, server.issues);
  }
});

test("Extract Fields fills only what was found; manually entered fields are not wiped", () => {
  const typed: FormState = { ...complete(), title: "My own headline", sourceName: "BSE" };
  const result = parseChatGPTNews("[IPOWEB NEWS]\nSUMMARY: A pasted summary that is long enough to count.\n[/IPOWEB NEWS]");
  const merged = mergeExtracted(typed, result.fields, result.found.map((l) => NEWS_LABEL_FIELDS[l]));
  assert.equal(merged.summary, "A pasted summary that is long enough to count.");
  assert.equal(merged.title, "My own headline", "not wiped by an empty parser value");
  assert.equal(merged.category, "ipo-news");
  assert.equal(merged.sourceName, "BSE");
  assert.equal(merged.image.url, IMG.url, "uploaded image kept");
  assert.deepEqual(fieldsOf(merged), []);
});

test("editing a field removes only that field's server error", () => {
  const issues = [{ field: "title", message: "x" }, { field: "featuredImage.url", message: "y" }, { field: "sourceUrl", message: "z" }];
  assert.deepEqual(withoutIssuesFor(issues, "title").map((i) => i.field), ["featuredImage.url", "sourceUrl"]);
  assert.deepEqual(withoutIssuesFor(issues, "image").map((i) => i.field), ["title", "sourceUrl"]);
});

// End-to-end flow through the same modules NewsEditor uses, in the order the admin acts,
// ending with the server's own payload checks. (A DOM click-through test needs a DOM library,
// which this project does not include.)
test("flow: manual fields → Extract (ChatGPT variant labels) → upload → alt → publish payload accepted by the server checks", async () => {
  const { readNewsPayload } = await import("@/lib/marketNews/api");
  // 1. Admin fills a couple of fields by hand.
  let s: FormState = { ...emptyFormState(), sourceName: "BSE", title: "Typed headline that will be replaced" };
  // 2. Pastes ChatGPT output that uses variant labels (no [IPOWEB NEWS] markers, "Title", "Body", "Source Link", "Image Alt Text").
  const paste = [
    "## Title", "Acme Tech IPO subscribed 45 times on final day",
    "Category: IPO News",
    "Summary: Acme Tech's ₹500 crore IPO drew strong demand from all investor categories.",
    "**Body:**", "Acme Tech Ltd's initial public offering closed today with an overall subscription of 45 times.", "", "Summary", "Retail investors bid 12 times their quota.",
    "Source Link: https://www.nseindia.com/market-data/all-upcoming-issues-ipo",
    "Image Alt Text: Acme Tech IPO subscription status",
  ].join("\n");
  const result = parseChatGPTNews(paste);
  s = mergeExtracted(s, result.fields, result.found.map((l) => NEWS_LABEL_FIELDS[l]));
  assert.equal(s.title, "Acme Tech IPO subscribed 45 times on final day");
  assert.equal(s.category, "ipo-news");
  assert.equal(s.sourceName, "BSE", "manual field kept (not in the paste)");
  assert.match(s.content, /Summary\nRetail investors/, "plain 'Summary' inside the article stays article text");
  assert.equal(s.image.alt, "Acme Tech IPO subscription status");
  // 3. Image upload completes (verified server response) while the alt text is already set.
  s = applyUploadedImage(s, IMG);
  // 4. Admin tweaks the alt text afterwards.
  s = setImageAlt(s, "Acme Tech IPO subscription status chart");
  // 5. Publish: client validation over the latest state.
  const check = validateForm(s, "publish");
  assert.deepEqual(check.blocking, [], JSON.stringify(check.blocking));
  // 6. Payload as sent (JSON) passes the server's own parsing and publish requirements.
  const body = JSON.parse(JSON.stringify({ intent: "publish", fields: check.input }));
  const { fields, intent } = readNewsPayload(body);
  assert.equal(intent, "publish");
  assert.deepEqual(newsRequirementIssues(fields, "publish"), []);
  assert.equal(fields.title, "Acme Tech IPO subscribed 45 times on final day");
  assert.equal(fields.featuredImage.url, IMG.url);
  assert.equal(fields.featuredImage.alt, "Acme Tech IPO subscription status chart", "latest alt text sent");
});

test("parser recognises common ChatGPT label variants (aliases, no colon, Hindi), deterministically", () => {
  const found = (t: string) => parseChatGPTNews(t).found;
  assert.deepEqual(found("HEADLINE\nAcme IPO opens\nCATEGORY\nIPO News"), ["HEADLINE", "CATEGORY"]);
  assert.deepEqual(found("## Headline\nAcme IPO opens"), ["HEADLINE"]);
  assert.deepEqual(found("Title - Acme IPO opens"), ["HEADLINE"]);
  assert.deepEqual(found("शीर्षक: Acme IPO\nश्रेणी: IPO News"), ["HEADLINE", "CATEGORY"]);
  assert.deepEqual(found("Source: NSE\nSource Link: https://www.nseindia.com/"), ["SOURCE NAME", "SOURCE URL"]);
  assert.deepEqual(found("Meta Title: x\nMeta Description: y"), ["SEO TITLE", "SEO DESCRIPTION"]);
  assert.deepEqual(found("Random text without labels"), [], "nothing invented");
});
