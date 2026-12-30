/**
 * Automatic, deterministic SEO for Market News (no AI, no network, no database).
 *
 * Every generated value is derived only from the article's own headline, summary, article text and
 * tags: nothing is invented. Manual values typed by the admin always take priority. The same
 * functions run on the server when an article is saved and in the admin preview, and on public
 * pages for older articles that have no stored SEO (generated when the page is displayed).
 */
import { newsCategoryName } from "./categories";
import { DEFAULT_NEWS_AUTHOR, slugifyNews } from "./schema";

export const SEO_TITLE_RANGE = [50, 60] as const;
export const SEO_DESCRIPTION_RANGE = [140, 160] as const;
export const SEO_SECONDARY_MAX = 6;
const BRAND = " | IPOWEB";
const SLUG_MAX = 70;

export type SeoKeywords = { primary: string; secondary: string[] };
export type SeoSource = "auto" | "manual" | "ai";
export type SeoField = "title" | "description" | "keywords";
export type NewsSeoInput = {
  title: string;
  summary: string;
  content: string;
  category?: string;
  tags?: string[];
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: Partial<SeoKeywords> | null;
  seoSource?: SeoSource | null;
  seoManualFields?: SeoField[] | null;
};
export type EffectiveNewsSeo = { title: string; description: string; keywords: SeoKeywords; source: SeoSource };

/* ---------------- Text helpers ---------------- */

/** Plain text from the article's light markdown (## headings, **bold**, [text](url), bullets). */
export function plainText(value: string) {
  return value
    .replace(/\[([^\]]+)\]\((?:https?:\/\/|\/)[^)\s]*\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*(?:[-*•]|\d+[.)])\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}

const DANGLING = new Set(["a", "an", "the", "of", "for", "to", "in", "on", "at", "by", "with", "and", "or", "&", "as", "from", "vs", "–", "-", "—", ":",
  // Hindi postpositions and conjunctions that cannot end a title.
  "की", "के", "का", "में", "से", "और", "को", "पर", "ने", "है", "हैं", "लिए", "तक", "या", "भी"]);

/** Cuts at a word boundary (never inside a number, ₹ amount, % or name) and drops dangling words. */
export function cutAtWord(text: string, max: number) {
  if (text.length <= max) return text;
  const words = text.slice(0, max + 1).split(" ");
  words.pop(); // the last word is partial (or ends exactly at max + 1)
  while (words.length > 1 && DANGLING.has(words[words.length - 1].toLowerCase().replace(/[,;:]+$/, ""))) words.pop();
  return words.join(" ").replace(/[\s,;:–—-]+$/, "");
}

const norm = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

/* ---------------- Title ---------------- */

/** Headline-based title: brand suffix only when it fits in 60 characters; never cut inside a word. */
export function generateSeoTitle(headline: string) {
  const h = plainText(headline);
  if (!h) return "";
  if ((h + BRAND).length <= SEO_TITLE_RANGE[1]) return h + BRAND;
  return cutAtWord(h, SEO_TITLE_RANGE[1]);
}

/**
 * Makes an automatic title unique among other articles' titles by adding a short distinguishing
 * label taken from the article itself (its date or category), then a number as a last resort.
 */
export function uniqueSeoTitle(title: string, taken: ReadonlySet<string>, labels: string[]) {
  if (!taken.has(norm(title))) return title;
  const base = title.endsWith(BRAND) ? title.slice(0, -BRAND.length) : title;
  for (const label of [...labels.filter(Boolean), "2", "3", "4", "5"]) {
    const suffix = ` – ${label}`;
    const candidate = cutAtWord(base, SEO_TITLE_RANGE[1] - suffix.length) + suffix;
    if (!taken.has(norm(candidate))) return candidate;
  }
  return `${cutAtWord(base, SEO_TITLE_RANGE[1] - 8)} – ${Date.now().toString(36).slice(-4)}`;
}

/* ---------------- Description ---------------- */

const sentences = (text: string) => text.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g)?.map((s) => s.trim()).filter(Boolean) ?? [];

/** Summary first; topped up with the article's opening sentences when shorter than 140 characters. */
export function generateSeoDescription(summary: string, content = "") {
  let text = plainText(summary);
  if (text.length < SEO_DESCRIPTION_RANGE[0]) {
    for (const s of sentences(plainText(content))) {
      if (text.length >= SEO_DESCRIPTION_RANGE[0]) break;
      if (text.toLowerCase().includes(s.toLowerCase())) continue; // the summary often repeats the lead
      const next = text ? `${/[.!?]$/.test(text) ? text : `${text}.`} ${s}` : s;
      if (next.length > SEO_DESCRIPTION_RANGE[1] && text.length >= 100) break;
      text = next;
    }
  }
  if (text.length <= SEO_DESCRIPTION_RANGE[1]) return text;
  // Prefer ending on a whole sentence when that keeps a useful length; otherwise cut at a word.
  const whole = sentences(text).reduce((acc, s) => ((acc ? `${acc} ${s}` : s).length <= SEO_DESCRIPTION_RANGE[1] ? (acc ? `${acc} ${s}` : s) : acc), "");
  if (whole.length >= 110) return whole;
  return `${cutAtWord(text, SEO_DESCRIPTION_RANGE[1] - 1)}…`;
}

/* ---------------- Keywords ---------------- */

/** Common, specific market terms; used only when the exact phrase appears in the article. */
const MARKET_TERMS = [
  "IPO GMP", "grey market premium", "price band", "lot size", "issue size", "subscription status", "IPO subscription",
  "allotment status", "IPO allotment", "listing date", "listing gain", "listing price", "anchor investors", "anchor book",
  "SME IPO", "mainboard IPO", "fresh issue", "offer for sale", "DRHP", "RHP", "record date", "ex-date", "bonus issue",
  "stock split", "dividend", "buyback", "rights issue", "quarterly results", "Q1 results", "Q2 results", "Q3 results",
  "Q4 results", "net profit", "revenue", "EBITDA", "Sensex", "Nifty 50", "Bank Nifty", "SEBI", "NSE", "BSE", "RBI",
];
const LEADING_FILLER = new Set(["the", "a", "an", "why", "how", "what", "when", "where", "who", "today", "breaking", "latest", "new", "big", "top", "watch", "explained"]);
/** Title Case headline verbs: a name ends before them ("Atomberg Technologies Fixes IPO Price Band"). */
const HEADLINE_VERBS = new Set(["fixes", "sets", "opens", "closes", "files", "gets", "launches", "announces", "lists", "raises", "plans", "reports", "posts", "jumps", "falls", "rises", "gains", "hits", "sees", "receives", "seeks", "secures", "signs", "wins", "bags", "targets", "declares", "approves", "cuts", "hikes", "slips", "surges", "soars", "drops", "climbs", "tanks", "rallies", "extends", "allots", "debuts", "makes", "enters", "acquires", "buys", "sells", "invests", "says", "expects", "beats", "misses", "records", "turns", "sees", "is", "are", "to", "will"]);
/** Names that legitimately end in a number ("Nifty 50", "Nifty Midcap 150"). */
const NUMBERED_NAMES = /^(nifty|midcap|smallcap|largecap|microcap|sensex|bankex|next)$/i;
const MONTHS = /^(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)$/i;
const NOT_A_NAME = new Set(["ipo", "ipos", "gmp", "today", "price", "band", "date", "dates", "issue", "size", "news", "update", "live", "day", "list", "check", "and", "of", "the", "in", "on", "for", "to", "with", "vs", "&"]);

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Whole-phrase, case-insensitive presence in the text (so no keyword is ever unsupported). */
export function phraseIn(text: string, phrase: string) {
  const p = phrase.trim();
  return Boolean(p) && new RegExp(`(?:^|[^\\p{L}\\p{N}])${escape(p)}(?=$|[^\\p{L}\\p{N}])`, "iu").test(text);
}

const isCap = (w: string) => /^[A-Z0-9₹&][\w&.'’₹-]*$/u.test(w) && /[A-Z0-9]/.test(w[0] === "₹" ? w.slice(1) : w[0]);

/** Runs of capitalised words in a headline ("Tata Capital IPO", "Reliance Industries"). */
function namedPhrases(text: string) {
  const out: string[] = [];
  let run: string[] = [];
  const flush = () => {
    while (run.length && LEADING_FILLER.has(run[0].toLowerCase())) run.shift();
    const meaningful = run.filter((w) => !NOT_A_NAME.has(w.toLowerCase()));
    if (meaningful.length && (run.length > 1 || /^[A-Z]{3,}$/.test(run[0]))) out.push(run.join(" "));
    run = [];
  };
  for (const raw of text.split(/\s+/)) {
    const w = raw.replace(/^[("'“‘]+|[)"'”’,:;.!?]+$/g, "");
    const numeric = /^\d+(?:[.,]\d+)*%?$/.test(w);
    // A number continues a name ("Nifty 50") but never starts one ("900 points"); a verb ends a name.
    if (w && HEADLINE_VERBS.has(w.toLowerCase())) flush();
    else if (w && (numeric ? run.length > 0 && /^\d{1,3}$/.test(w) && NUMBERED_NAMES.test(run[run.length - 1]) : isCap(w))) run.push(w);
    else flush();
    if (/[,:;.!?)]$/.test(raw)) flush();
  }
  flush();
  return out;
}

/** Not a number, date, brand name or an over-long fragment. */
function usefulKeyword(k: string) {
  const words = k.split(" ");
  return words.length <= 5 && !/^[\d₹]/.test(k) && !words.some((w) => MONTHS.test(w)) && norm(k) !== "ipoweb";
}

export function generateSeoKeywords(input: Pick<NewsSeoInput, "title" | "summary" | "content" | "category" | "tags">): SeoKeywords {
  const headline = plainText(input.title);
  const all = `${headline} ${plainText(input.summary)} ${plainText(input.content)}`;
  // "<Company> IPO": the capitalised words right before "IPO", stopping at a verb; generic or numeric words are not a company name.
  const ipo = headline.match(/((?:[A-Z0-9][\w&.'’-]*\s+){0,5}[A-Z0-9][\w&.'’-]*)\s+(?:SME\s+)?IPO\b/u);
  const beforeIPO = ipo ? ipo[1].split(/\s+/) : [];
  const verbAt = beforeIPO.findIndex((w) => HEADLINE_VERBS.has(w.toLowerCase()));
  const ipoName = (verbAt >= 0 ? beforeIPO.slice(0, verbAt) : beforeIPO)
    .filter((w) => isCap(w) && !LEADING_FILLER.has(w.toLowerCase()) && !/^\d/.test(w) && !["sme", "mainboard", "upcoming"].includes(w.toLowerCase()));
  const phrases = namedPhrases(headline);
  // Fallbacks stay inside the headline: a known market term it contains, then a single proper noun.
  const term = MARKET_TERMS.find((t) => phraseIn(headline, t)) ?? "";
  const single = headline.split(/\s+/).map((w) => w.replace(/^[("'“‘]+|[)"'”’,:;.!?]+$/g, "")).find((w) => isCap(w) && w.length >= 4 && !LEADING_FILLER.has(w.toLowerCase()) && !NOT_A_NAME.has(w.toLowerCase())) ?? "";
  // After an IPO name, the earliest named phrase or market term in the headline.
  const pos = (p: string) => { const i = headline.toLowerCase().indexOf(p.toLowerCase()); return i < 0 ? Infinity : i; };
  const named = [...phrases.filter(usefulKeyword), ...MARKET_TERMS.filter((t) => phraseIn(headline, t))].sort((a, b) => pos(a) - pos(b));
  const candidates = [ipoName.length ? `${ipoName.join(" ")} IPO` : "", ipoName.join(" "), ...named, term, single];
  const primary = candidates.find((c) => c && phraseIn(all, c)) ?? "";

  const seen = new Set([norm(primary)]);
  const secondary: string[] = [];
  const add = (k: string) => {
    const v = k.trim().replace(/\s+/g, " ");
    if (!v || secondary.length >= SEO_SECONDARY_MAX || seen.has(norm(v)) || !usefulKeyword(v) || !phraseIn(all, v)) return;
    seen.add(norm(v));
    secondary.push(v);
  };
  if (ipoName.length) add(ipoName.join(" "));
  for (const tag of input.tags ?? []) add(tag);
  for (const p of [...phrases, ...namedPhrases(plainText(input.summary))]) add(p);
  for (const term of MARKET_TERMS) add(term);
  const category = input.category ? newsCategoryName(input.category) : "";
  if (category) add(category);
  return { primary, secondary };
}

/* ---------------- Slug ---------------- */

const SLUG_STOPWORDS = new Set(["a", "an", "the", "of", "for", "to", "in", "on", "at", "by", "with", "and", "or", "is", "are", "was", "were", "be", "from", "as", "its", "this", "that", "will", "has", "have"]);

/**
 * Fixed glossary for common Hindi finance words in mixed headlines, so slugs keep their meaning
 * ("₹456 करोड़" → "456-crore"). Other Hindi words are left out of the slug (Roman characters only).
 */
const HINDI_SLUG_WORDS = new Map<string, string>(([
  ["करोड़", "crore"], ["लाख", "lakh"], ["शेयर", "shares"], ["शेयरों", "shares"], ["आईपीओ", "ipo"], ["बाजार", "market"], ["बाज़ार", "market"], ["निवेशक", "investors"], ["निवेशकों", "investors"], ["लिस्टिंग", "listing"], ["सब्सक्रिप्शन", "subscription"], ["अलॉटमेंट", "allotment"], ["नतीजे", "results"], ["मुनाफा", "profit"], ["मुनाफ़ा", "profit"], ["कंपनी", "company"], ["प्रीमियम", "premium"], ["डिविडेंड", "dividend"], ["बोनस", "bonus"], ["रिकॉर्ड", "record"], ["तारीख", "date"], ["प्राइस", "price"], ["बैंड", "band"], ["सेंसेक्स", "sensex"], ["निफ्टी", "nifty"],
  // Decomposed spellings (letter + nukta) map to the same English word.
] as [string, string][]).map(([k, v]) => [k.normalize("NFC"), v]));
const DEVANAGARI = /[\u0900-\u097F]/;

/**
 * Short, readable English slug from the headline: filler words removed, ≤ 70 characters. In mixed
 * Hindi–English headlines English names, IPO terms and numbers are kept; a number is kept only next
 * to an English (or glossary) word so it never stands alone without its meaning.
 */
export function generateSeoSlug(headline: string) {
  type Tok = { word: string; numeric: boolean } | null;
  const toks: Tok[] = plainText(headline).split(/\s+/).flatMap((raw): Tok[] => {
    const bare = raw.replace(/^[("'“‘]+|[)"'”’,:;.!?।]+$/g, "");
    if (DEVANAGARI.test(bare)) {
      const mapped = HINDI_SLUG_WORDS.get(bare.replace(/[^\u0900-\u097F]/g, "").normalize("NFC"));
      const latin = slugifyNews(bare.replace(/[\u0900-\u097F]+/g, " "));
      return mapped ? [...(latin ? latin.split("-").map((w) => ({ word: w, numeric: /^\d+$/.test(w) })) : []), { word: mapped, numeric: false }] : [null];
    }
    const parts = slugifyNews(bare).split("-").filter(Boolean);
    return parts.length ? parts.map((w) => ({ word: w, numeric: /^\d+$/.test(w) })) : [];
  });
  const words = toks.filter((t, i): t is NonNullable<Tok> => {
    if (!t) return false;
    if (!t.numeric) return true;
    const near = (j: number) => { const x = toks[j]; return Boolean(x && !x.numeric); };
    return near(i - 1) || near(i + 1) || (Boolean(toks[i - 1]?.numeric) && near(i - 2)) || (Boolean(toks[i + 1]?.numeric) && near(i + 2));
  }).map((t) => t.word);
  const kept = words.filter((w) => !SLUG_STOPWORDS.has(w));
  const tokens = kept.length >= 3 ? kept : words;
  let slug = "";
  for (const t of tokens) {
    const next = slug ? `${slug}-${t}` : t;
    if (next.length > SLUG_MAX) break;
    slug = next;
  }
  const fallback = slugifyNews(plainText(headline));
  return slug || fallback.slice(0, SLUG_MAX).replace(/-+$/, "");
}

/* ---------------- Resolution (manual first) ---------------- */

const hasKeywords = (k?: Partial<SeoKeywords> | null) => Boolean(k?.primary?.trim() || k?.secondary?.some((s) => s.trim()));

/**
 * SEO fields the admin typed. Stored explicitly since seoManualFields was added; for older articles
 * it is inferred: a stored title/description was typed by hand (there was no generator before),
 * and keywords did not exist.
 */
export function manualSeoFields(article: Pick<NewsSeoInput, "seoTitle" | "seoDescription" | "seoKeywords" | "seoSource" | "seoManualFields">): SeoField[] {
  if (Array.isArray(article.seoManualFields)) return article.seoManualFields;
  if (article.seoSource === "auto") return [];
  return [article.seoTitle?.trim() && "title", article.seoDescription?.trim() && "description", article.seoSource === "manual" && hasKeywords(article.seoKeywords) && "keywords"].filter(Boolean) as SeoField[];
}

/** Stored values of the manual fields only; automatic fields come back empty so they are regenerated. */
export function typedSeoFrom(article: Pick<NewsSeoInput, "seoTitle" | "seoDescription" | "seoKeywords" | "seoSource" | "seoManualFields">) {
  const manual = new Set(manualSeoFields(article));
  return {
    seoTitle: manual.has("title") ? article.seoTitle ?? "" : "",
    seoDescription: manual.has("description") ? article.seoDescription ?? "" : "",
    seoKeywords: manual.has("keywords") ? { primary: article.seoKeywords?.primary ?? "", secondary: [...(article.seoKeywords?.secondary ?? [])] } : { primary: "", secondary: [] as string[] },
  };
}

/**
 * Values used on save: each field the admin typed is kept exactly; every empty field is generated.
 * `seoSource` is "manual" when any SEO field was typed, otherwise "auto".
 */
export function resolveNewsSeoForSave(input: NewsSeoInput, options: { takenTitles?: ReadonlySet<string>; labels?: string[] } = {}) {
  const typedTitle = input.seoTitle?.trim() ?? "";
  const typedDescription = input.seoDescription?.trim() ?? "";
  const typedPrimary = input.seoKeywords?.primary?.trim() ?? "";
  const typedSecondary = (input.seoKeywords?.secondary ?? []).map((s) => s.trim()).filter(Boolean);
  const generated = generateSeoKeywords(input);
  const taken = options.takenTitles ?? new Set<string>();
  const issues: { field: string; message: string }[] = [];
  if (typedTitle && taken.has(norm(typedTitle))) issues.push({ field: "seoTitle", message: "Another article already uses this SEO title. Make it unique." });
  return {
    issues,
    values: {
      seoTitle: typedTitle || uniqueSeoTitle(generateSeoTitle(input.title), taken, options.labels ?? []),
      seoDescription: typedDescription || generateSeoDescription(input.summary, input.content),
      seoKeywords: {
        primary: typedPrimary || generated.primary,
        secondary: (typedSecondary.length ? [...new Set(typedSecondary)] : generated.secondary).slice(0, SEO_SECONDARY_MAX),
      },
      seoSource: (typedTitle || typedDescription || typedPrimary || typedSecondary.length ? "manual" : "auto") as SeoSource,
      seoManualFields: [typedTitle && "title", typedDescription && "description", (typedPrimary || typedSecondary.length) && "keywords"].filter(Boolean) as SeoField[],
    },
  };
}

/**
 * What a public page renders. Stored values win; older articles without stored SEO get values
 * generated from their own text when the page is displayed (no database writes).
 */
export function effectiveNewsSeo(article: NewsSeoInput): EffectiveNewsSeo {
  const stored = article.seoKeywords;
  return {
    title: article.seoTitle?.trim() || generateSeoTitle(article.title),
    description: article.seoDescription?.trim() || generateSeoDescription(article.summary, article.content),
    keywords: hasKeywords(stored) ? { primary: stored?.primary?.trim() ?? "", secondary: (stored?.secondary ?? []).filter(Boolean) } : generateSeoKeywords(article),
    source: article.seoSource ?? (article.seoTitle?.trim() || article.seoDescription?.trim() ? "manual" : "auto"),
  };
}

/** Admin form values for an article: automatic SEO is shown as empty (placeholders preview it). */
export function editableSeo(article: Pick<NewsSeoInput, "seoTitle" | "seoDescription" | "seoKeywords" | "seoSource" | "seoManualFields">) {
  const typed = typedSeoFrom(article);
  return { seoTitle: typed.seoTitle, seoDescription: typed.seoDescription, primary: typed.seoKeywords.primary, secondary: typed.seoKeywords.secondary.join(", ") };
}

/* ---------------- Structured data ---------------- */

const ORGANIZATION_AUTHOR = /\b(desk|team|bureau|staff|newsroom|editorial|research|ipoweb)\b/i;

/** Person for a named author; Organization for the IPOWEB News Desk or team bylines. */
export function newsAuthorSchema(author: string | undefined, siteUrl: string) {
  const name = author?.trim() || DEFAULT_NEWS_AUTHOR;
  return ORGANIZATION_AUTHOR.test(name) ? { "@type": "Organization", name, url: `${siteUrl}/` } : { "@type": "Person", name };
}

export type NewsArticleSchemaInput = NewsSeoInput & {
  slug: string;
  author?: string;
  featuredImage: { url: string };
  publishedAt: string | null;
  updatedAt: string;
  sourceUrl?: string;
};

/**
 * Language of an article from its own headline, summary and the opening of its body: "hi" when
 * Devanagari letters make up at least 30% of the letters (Hindi articles mix in English names such as
 * "PhonePe IPO" or "Renewable Power"), else "en".
 */
export function newsLanguage(article: { title: string; summary: string; content?: string }): "hi" | "en" {
  const text = `${article.title} ${article.summary} ${(article.content ?? "").slice(0, 1500)}`;
  const devanagari = (text.match(/[\u0900-\u097F]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  return devanagari + latin > 0 && devanagari / (devanagari + latin) >= 0.3 ? "hi" : "en";
}
/** BCP 47 tag and Open Graph locale for an article's language (India). */
export const newsLocale = (lang: "hi" | "en") => (lang === "hi" ? { bcp47: "hi-IN", og: "hi_IN" } : { bcp47: "en-IN", og: "en_IN" });

export function buildNewsArticleJsonLd(article: NewsArticleSchemaInput, site: { url: string; name: string; logo: string; articleUrl: string }) {
  const seo = effectiveNewsSeo(article);
  const keywords = [seo.keywords.primary, ...seo.keywords.secondary].filter(Boolean);
  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    "@id": `${site.articleUrl}#article`,
    mainEntityOfPage: site.articleUrl,
    headline: plainText(article.title).slice(0, 110).trim(),
    description: seo.description,
    image: [article.featuredImage.url || site.logo],
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    articleSection: article.category ? newsCategoryName(article.category) : undefined,
    ...(keywords.length ? { keywords: keywords.join(", ") } : {}),
    inLanguage: newsLocale(newsLanguage(article)).bcp47,
    author: newsAuthorSchema(article.author, site.url),
    publisher: { "@id": `${site.url}/#organization`, "@type": "Organization", name: site.name, logo: { "@type": "ImageObject", url: site.logo } },
    ...(article.sourceUrl ? { isBasedOn: article.sourceUrl } : {}),
  };
}

/** Required NewsArticle properties are present and well-formed (used by tests and Data Health). */
export function newsArticleSchemaIssues(schema: Record<string, unknown>) {
  const issues: string[] = [];
  const absolute = (v: unknown) => typeof v === "string" && /^https:\/\/[^\s]+$/.test(v);
  const date = (v: unknown) => typeof v === "string" && !Number.isNaN(Date.parse(v));
  try { JSON.parse(JSON.stringify(schema)); } catch { issues.push("not serialisable JSON"); }
  if (schema["@type"] !== "NewsArticle") issues.push("@type");
  if (typeof schema.headline !== "string" || !schema.headline || schema.headline.length > 110) issues.push("headline");
  if (typeof schema.description !== "string" || !schema.description) issues.push("description");
  if (!Array.isArray(schema.image) || !schema.image.length || !schema.image.every(absolute)) issues.push("image");
  if (!date(schema.datePublished)) issues.push("datePublished");
  if (!date(schema.dateModified)) issues.push("dateModified");
  if (!absolute(schema.mainEntityOfPage)) issues.push("mainEntityOfPage");
  if (typeof schema.articleSection !== "string" || !schema.articleSection) issues.push("articleSection");
  const author = schema.author as { "@type"?: string; name?: string } | undefined;
  if (!author?.name || !["Person", "Organization"].includes(author["@type"] ?? "")) issues.push("author");
  const publisher = schema.publisher as { name?: string; logo?: { url?: string } } | undefined;
  if (!publisher?.name || !absolute(publisher.logo?.url)) issues.push("publisher");
  return issues;
}
