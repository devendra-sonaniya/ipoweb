/**
 * Editorial quality gate for every Web Story type (pure; enforced by the server before any publish).
 *
 * errors   block publishing (nothing is published while any error remains)
 * warnings must each be acknowledged by the editor before publishing
 * Passing this gate and the technical checks (AMP validator, layout) makes a story eligible to publish.
 * It does not guarantee indexing, ranking or Google Discover placement: Google decides those independently.
 */
import { DISCLAIMER } from "@/scripts/web-stories/story.mjs";
import type { StoryInput } from "./model";
import { storyInputFromIpo } from "./fromIpo";
import { assessImage, isHttpsUrl, isIpowebUrl, manualProblems, marketNewsSlug, MANUAL_LIMITS, newsProblems, type ManualContent, type NewsContent, type StoryImage, type StoryType } from "./storyTypes";
import { manualTitle, newsDescription, newsTitle } from "./templates";

export type QualityIssue = { code: string; level: "error" | "warning"; message: string };
export type QualityReport = { ok: boolean; errors: QualityIssue[]; warnings: QualityIssue[]; note: string };
export const DISCOVER_NOTE = "Passing these checks makes the story eligible to publish. It does not guarantee indexing, ranking or Google Discover placement; Google decides those independently.";

/** Facts the repository looks up for the gate (other stories, linked records, source reachability). */
export type QualityContext = {
  slug: string;
  /** Other stories (any status) for duplicate checks; the story itself excluded. */
  others: { slug: string; title: string; description: string }[];
  /** IPO_AUTO: the IPO record as stored now (for comparison), or null when it no longer exists. */
  ipoRecord?: Record<string, unknown> | null;
  /** NEWS: whether the linked Market News article is published (null = not linked). */
  relatedNewsPublished?: boolean | null;
  /** NEWS: whether the linked IPO record exists (null = not linked). */
  relatedIpoExists?: boolean | null;
  /** NEWS: result of a reachability check of the source URL (null = not checked). */
  sourceReachable?: boolean | null;
  fictional?: boolean;
};

/* ------------------------------ language rules ------------------------------ */

const RULES: { code: string; level: "error" | "warning"; re: RegExp; message: (m: string) => string }[] = [
  { code: "guaranteed-returns", level: "error", re: /\b(guarantee[sd]?|assured|risk[- ]?free|sure[- ]?shot|no[- ]risk|zero[- ]risk|can'?t lose|cannot lose|100\s?% (?:safe|profit|returns?|gains?)|double your money|fixed returns?)\b/i, message: (m) => `Guaranteed-return or risk-free language ("${m}"). Investments carry risk; remove it.` },
  { code: "investment-solicitation", level: "error", re: /\b(buy now|apply now|invest now|subscribe now|must (?:buy|apply|invest)|don'?t miss|last chance|hurry|jackpot|multibagger|to the moon|easy money|get rich)\b/i, message: (m) => `Promotional call to invest ("${m}"). Stories inform; they must not urge readers to buy or apply.` },
  { code: "clickbait", level: "warning", re: /(you won'?t believe|shocking|must[- ]see|jaw[- ]dropping|mind[- ]blowing|what happens next|this one|secret|bombshell|insane|unbelievable|!{2,}|\?{2,})/i, message: (m) => `Possible clickbait ("${m}"). Headlines must describe the content accurately.` },
  { code: "promotional", level: "warning", re: /\b(best ipo ever|biggest ever|huge gains?|massive (?:gains?|profits?|returns?)|bumper (?:listing|returns?|gains?)|blockbuster|skyrocket\w*|explosive)\b/i, message: (m) => `Promotional or exaggerated wording ("${m}"). Use neutral, factual language.` },
];
const SHOUTING = /\b[A-Z]{3,}(?:\s+[A-Z]{3,}){2,}\b/;
const KNOWN_CAPS = /\b(IPO|GMP|SME|NSE|BSE|SEBI|RHP|DRHP|NFO|FPO|OFS|QIB|NII|HNI|RBI|GDP|CPI|FII|DII|IPOWEB|NIFTY|SENSEX|AMC|ETF|LIC|IT|EPS|PE|ROE|ROCE|EBITDA|PAT|USD|INR)\b/g;
const GMP = /\b(gmp|grey[- ]?market(?: premium)?)\b/i;
const GMP_LABEL = /\b(unofficial|estimate[sd]?|indicative|not official|unregulated)\b/i;
const FIGURE = /(₹\s?\d|rs\.?\s?\d|\d+(?:\.\d+)?\s?(?:%|crore|cr\b|lakh|times|x\b|bn|billion|million))/i;

function languageIssues(fields: { label: string; text: string }[]) {
  const out: QualityIssue[] = [];
  for (const { label, text } of fields) {
    if (!text) continue;
    for (const r of RULES) {
      const m = r.re.exec(text);
      if (m) out.push({ code: `${r.code}:${label}`, level: r.level, message: `${label}: ${r.message(m[0])}` });
    }
    if (SHOUTING.test(text.replace(KNOWN_CAPS, ""))) out.push({ code: `shouting:${label}`, level: "warning", message: `${label}: several words in capitals read as shouting/clickbait.` });
  }
  return out;
}

/** GMP must always be presented as an unofficial, dated estimate. */
function gmpIssues(fields: { label: string; text: string }[], hasDate: boolean) {
  const all = fields.map((f) => f.text).join("\n");
  if (!GMP.test(all)) return [];
  const out: QualityIssue[] = [];
  if (!GMP_LABEL.test(all)) out.push({ code: "gmp-unlabelled", level: "error", message: "GMP is mentioned without saying it is an unofficial estimate. Label it as unofficial (grey market, not from SEBI/NSE/BSE or the company)." });
  if (!hasDate) out.push({ code: "gmp-undated", level: "warning", message: "GMP is time-sensitive: state the date it was observed." });
  return out;
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
function duplicateIssues(title: string, description: string, ctx: QualityContext): QualityIssue[] {
  const out: QualityIssue[] = [];
  if (ctx.others.some((o) => norm(o.title) === norm(title))) out.push({ code: "duplicate-title", level: "error", message: `Another story already uses the title "${title}". Every story needs a unique title.` });
  if (description && ctx.others.some((o) => o.description && norm(o.description) === norm(description))) out.push({ code: "duplicate-description", level: "error", message: "Another story already uses the same description. Write a unique description." });
  if (ctx.others.some((o) => o.slug === ctx.slug)) out.push({ code: "duplicate-slug", level: "error", message: `The URL /web-stories/${ctx.slug} is already used by another story.` });
  return out;
}

function seoIssues(title: string, description: string): QualityIssue[] {
  const out: QualityIssue[] = [];
  if (title.length > 70) out.push({ code: "seo-title-long", level: "warning", message: `SEO title is ${title.length} characters; search results usually show about 60–70.` });
  if (title.length < 15) out.push({ code: "seo-title-short", level: "warning", message: "SEO title is very short; describe the story clearly." });
  if (!description) out.push({ code: "seo-description-missing", level: "warning", message: "No description: add a short description or SEO description." });
  else if (description.length < 50) out.push({ code: "seo-description-short", level: "warning", message: "SEO description is short (under 50 characters)." });
  else if (description.length > 160) out.push({ code: "seo-description-long", level: "warning", message: `SEO description is ${description.length} characters; about 150–160 are usually shown.` });
  return out;
}

function imageIssues(images: { img: StoryImage; label: string }[]): QualityIssue[] {
  const out: QualityIssue[] = [];
  const seen = new Map<string, string>();
  for (const { img, label } of images) {
    const a = assessImage(img.width, img.height);
    if (a.lowResolution) out.push({ code: `image-low-res:${label}`, level: "error", message: `${label}: ${a.message}` });
    else if (!a.isPortrait916 && img.fit === "cover") out.push({ code: `image-crop:${label}`, level: "warning", message: `${label}: not 9:16 and set to "Crop"; check the preview that nothing important is cut off (or choose "Fit").` });
    else if (!a.isPortrait916) out.push({ code: `image-fit:${label}`, level: "warning", message: `${label}: not 9:16; shown whole ("Fit") with a blurred background.` });
    if (seen.has(img.publicId)) out.push({ code: `image-repeated:${label}`, level: "error", message: `${label} repeats the image of ${seen.get(img.publicId)}.` });
    else seen.set(img.publicId, label);
  }
  return out;
}

function repeatedText(slides: { label: string; text: string }[]): QualityIssue[] {
  const out: QualityIssue[] = [];
  const seen = new Map<string, string>();
  for (const s of slides) {
    const key = norm(s.text);
    if (!key) continue;
    if (seen.has(key)) out.push({ code: `repeated-slide:${s.label}`, level: "error", message: `${s.label} repeats ${seen.get(key)}.` });
    else seen.set(key, s.label);
  }
  return out;
}

function finish(errors: QualityIssue[], warnings: QualityIssue[]): QualityReport {
  const uniq = (l: QualityIssue[]) => l.filter((x, i) => l.findIndex((y) => y.code === x.code) === i);
  const e = uniq(errors), w = uniq(warnings);
  return { ok: e.length === 0, errors: e, warnings: w, note: DISCOVER_NOTE };
}
const split = (issues: QualityIssue[]) => [issues.filter((i) => i.level === "error"), issues.filter((i) => i.level === "warning")] as const;
const asErrors = (problems: string[], code: string) => problems.map((message, i): QualityIssue => ({ code: `${code}-${i}`, level: "error", message }));
const common = (ctx: QualityContext): QualityIssue[] => (ctx.fictional ? [{ code: "fictional", level: "error", message: "Fictional/test stories cannot be published." }] : []);

/* ------------------------------ per type ------------------------------ */

export function manualQuality(c: ManualContent, ctx: QualityContext): QualityReport {
  const title = manualTitle(c);
  const fields = [{ label: "Title", text: c.title }, { label: "SEO title", text: c.seoTitle ?? "" }, { label: "Description", text: c.description ?? "" }, { label: "SEO description", text: c.seoDescription ?? "" }, ...c.slides.map((s, i) => ({ label: `Slide ${i + 1} image description`, text: s.alt ?? "" }))];
  const issues: QualityIssue[] = [...common(ctx), ...asErrors(manualProblems(c, { forPublish: true }), "structure"), ...languageIssues(fields), ...gmpIssues(fields, false), ...duplicateIssues(title, c.seoDescription || c.description || "", ctx), ...seoIssues(title, c.seoDescription || c.description || ""), ...imageIssues(c.slides.map((img, i) => ({ img, label: `Slide ${i + 1}` })))];
  const missingAlt = c.slides.filter((s) => !s.alt).length;
  if (missingAlt) issues.push({ code: "alt-missing", level: "warning", message: `${missingAlt} of ${c.slides.length} images have no image description (used by screen readers and search engines). Text inside images cannot be read by search engines.` });
  if (!c.description) issues.push({ code: "image-only", level: "warning", message: "Image-only story without a description. Add a short description so readers and search engines know what it covers." });
  if (c.slides.length === 1) issues.push({ code: "single-slide", level: "warning", message: "Only one slide. Stories usually tell a short sequence (about 4–10 slides)." });
  if (c.slides.length > MANUAL_LIMITS.maxSlides) issues.push({ code: "too-many", level: "error", message: `More than ${MANUAL_LIMITS.maxSlides} slides.` });
  if (c.destinationUrl && !isIpowebUrl(c.destinationUrl)) issues.push({ code: "external-destination", level: "warning", message: `The destination link leaves IPOWEB (${new URL(c.destinationUrl).hostname}). Confirm it is a trustworthy, relevant page.` });
  const [e, w] = split(issues);
  return finish(e, w);
}

export function newsQuality(c: NewsContent, ctx: QualityContext): QualityReport {
  const title = newsTitle(c), description = newsDescription(c);
  const slideFields = c.slides.map((s, i) => ({ label: `Slide ${i + 2}`, text: `${s.heading}\n${s.text}` }));
  const fields = [{ label: "Headline", text: c.headline }, { label: "SEO title", text: c.seoTitle ?? "" }, { label: "Summary", text: c.summary }, { label: "SEO description", text: c.seoDescription ?? "" }, ...slideFields];
  const issues: QualityIssue[] = [...common(ctx), ...asErrors(newsProblems(c, { forPublish: true }), "structure"), ...languageIssues(fields), ...gmpIssues(fields, /\b(as of|on \d|\d{1,2} \w{3,9} \d{4})/i.test(fields.map((f) => f.text).join(" "))), ...duplicateIssues(title, description, ctx), ...seoIssues(title, description), ...repeatedText(slideFields), ...imageIssues([...(c.cover ? [{ img: c.cover, label: "Cover image" }] : []), ...c.slides.flatMap((s, i) => (s.image ? [{ img: s.image, label: `Slide ${i + 2} image` }] : []))])];
  if (c.sourceUrl && isHttpsUrl(c.sourceUrl) && isIpowebUrl(c.sourceUrl)) issues.push({ code: "source-self", level: "warning", message: "The source URL is an IPOWEB page. Link the original source (exchange filing, regulator, company or the reporting publication)." });
  if (ctx.sourceReachable === false) issues.push({ code: "source-unreachable", level: "warning", message: "The source URL could not be opened from the server. Check it manually before publishing." });
  if (ctx.relatedNewsPublished === false) issues.push({ code: "related-news-missing", level: "error", message: `The related Market News article (${marketNewsSlug(c.relatedNewsUrl)}) is not published on IPOWEB. Remove the link or publish the article first.` });
  if (ctx.relatedIpoExists === false) issues.push({ code: "related-ipo-missing", level: "error", message: "The related IPO record no longer exists." });
  const figures = fields.filter((f) => FIGURE.test(f.text)).map((f) => f.label);
  if (figures.length) issues.push({ code: "figures-verify", level: "warning", message: `Financial figures appear in: ${figures.join(", ")}. Confirm every figure, date and quote matches ${c.sourceName || "the source"} exactly.` });
  if (c.publicationDate && Date.parse(`${c.publicationDate}T00:00:00Z`) > Date.now() + 86_400_000) issues.push({ code: "future-date", level: "error", message: "Publication date is in the future." });
  const heavy = c.slides.map((s, i) => (s.text.length > 200 ? `Slide ${i + 2}` : null)).filter(Boolean);
  if (heavy.length) issues.push({ code: "text-heavy", level: "warning", message: `Text-heavy slides (${heavy.join(", ")}): keep each slide to one or two short sentences.` });
  if (c.headline && c.summary && norm(c.headline) === norm(c.summary)) issues.push({ code: "summary-repeats-headline", level: "warning", message: "The summary repeats the headline; summarise the news instead." });
  const [e, w] = split(issues);
  return finish(e, w);
}

/** IPO_AUTO: editorial text checks plus a comparison of the story's figures with the IPO record as stored now. */
export function ipoQuality(input: StoryInput, ctx: QualityContext): QualityReport {
  const title = input.seo_title || `${input.name} IPO: Price Band, Dates, GMP & Subscription`;
  const slides = (input.slides ?? []).map((s, i) => ({ label: `Slide ${i + 1}`, text: [s?.kicker, s?.heading, s?.text, s?.cta_label].filter(Boolean).join("\n") }));
  const fields = [{ label: "Headline", text: input.headline ?? "" }, { label: "SEO title", text: input.seo_title ?? "" }, { label: "SEO description", text: input.seo_description ?? "" }, { label: "Overview", text: input.overview ?? "" }, ...slides];
  const issues: QualityIssue[] = [...common(ctx), ...languageIssues(fields), ...duplicateIssues(title, input.seo_description ?? "", ctx), ...repeatedText(slides)];
  // The template always labels the GMP slide as unofficial and shows its date; free text must not drop that.
  const custom = fields.filter((f) => GMP.test(f.text) && !GMP_LABEL.test(f.text)).map((f) => f.label);
  if (custom.length) issues.push({ code: "gmp-unlabelled", level: "error", message: `GMP is mentioned without "unofficial"/"estimate" in: ${custom.join(", ")}.` });
  if (input.gmp) issues.push({ code: "gmp-time-sensitive", level: "warning", message: `GMP ₹${input.gmp.value} (as of ${input.gmp.as_of}) is an unofficial, time-sensitive estimate. Confirm it is current; the story labels it unofficial and shows this disclaimer: "${DISCLAIMER}"` });
  if (ctx.ipoRecord === null) issues.push({ code: "ipo-missing", level: "error", message: "The IPO record for this story no longer exists. Verified data cannot be confirmed." });
  else if (ctx.ipoRecord) {
    const now = storyInputFromIpo(ctx.ipoRecord);
    const differs: string[] = [];
    const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    if (!same(input.price_band, now.price_band)) differs.push("price band");
    if (!same(input.lot_size, now.lot_size)) differs.push("lot size");
    if (!same(input.issue_size_cr, now.issue_size_cr)) differs.push("issue size");
    if (!same(input.exchange, now.exchange)) differs.push("exchange");
    for (const k of ["open", "close", "allotment", "listing"] as const) if (!same(input.dates[k], now.dates[k])) differs.push(`${k} date`);
    if (input.category !== now.category) differs.push("category");
    if (differs.length) issues.push({ code: "ipo-differs", level: "warning", message: `Differs from the IPO record as stored now: ${differs.join(", ")}. Confirm the story's values are correct (the IPO record may have been updated).` });
    const missing = [input.price_band ? null : "price band", input.lot_size ? null : "lot size", input.dates.open ? null : "open date", input.dates.close ? null : "close date"].filter(Boolean);
    if (missing.length) issues.push({ code: "ipo-incomplete", level: "warning", message: `Not yet available: ${missing.join(", ")} (shown as "To be announced").` });
  }
  const [e, w] = split(issues);
  return finish(e, w);
}

export function qualityReport(type: StoryType, data: { input?: StoryInput; content?: ManualContent | NewsContent }, ctx: QualityContext): QualityReport {
  if (type === "MANUAL_IMAGE") return manualQuality(data.content as ManualContent, ctx);
  if (type === "NEWS") return newsQuality(data.content as NewsContent, ctx);
  return ipoQuality(data.input as StoryInput, ctx);
}

/** The editor's decision sent with Publish. */
export type PublishApproval = { editorial: boolean; sourceVerified: boolean; acknowledgedWarnings: string[] };
export function parseApproval(v: unknown): PublishApproval {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { editorial: o.editorial === true, sourceVerified: o.sourceVerified === true, acknowledgedWarnings: Array.isArray(o.acknowledgedWarnings) ? o.acknowledgedWarnings.filter((x): x is string => typeof x === "string").slice(0, 200) : [] };
}
/** Reasons the approval is not sufficient for this report (empty = may proceed to the technical checks). */
export function approvalProblems(type: StoryType, report: QualityReport, approval: PublishApproval) {
  const p: string[] = [];
  if (!approval.editorial) p.push("Editorial approval is required: confirm you have reviewed the complete story and its facts.");
  if (type === "NEWS" && !approval.sourceVerified) p.push("Source verification is required: confirm every fact, figure, date and quote was checked against the cited source.");
  const missing = report.warnings.filter((w) => !approval.acknowledgedWarnings.includes(w.code));
  if (missing.length) p.push(`Acknowledge each warning before publishing (${missing.length} not acknowledged).`);
  return p;
}
