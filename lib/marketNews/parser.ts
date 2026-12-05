import { resolveNewsCategory } from "./categories";
import { emptyNewsFields, type FieldIssue, type NewsFields } from "./schema";

/**
 * Deterministic parser for the "[IPOWEB NEWS] ... [/IPOWEB NEWS]" package pasted
 * from ChatGPT. No AI or network calls. Output is a draft for admin review only.
 */
const LABELS = {
  "HEADLINE": "title",
  "CATEGORY": "category",
  "SUMMARY": "summary",
  "TAGS": "tags",
  "SEO TITLE": "seoTitle",
  "SEO DESCRIPTION": "seoDescription",
  "ARTICLE": "content",
  "KEY HIGHLIGHTS": "highlights",
  "SOURCE NAME": "sourceName",
  "SOURCE URL": "sourceUrl",
  "IMAGE ALT": "imageAlt",
  "AUTHOR": "author",
  "SLUG": "slug",
  "RELATED LINKS": "relatedLinks",
} as const;
type Label = keyof typeof LABELS;
/** Pasted-package label → form field it fills (used to merge only the fields that were found). */
export const NEWS_LABEL_FIELDS: Readonly<Record<string, string>> = LABELS;

const REQUIRED: Label[] = ["HEADLINE", "CATEGORY", "SUMMARY", "ARTICLE", "SOURCE NAME", "SOURCE URL", "IMAGE ALT"];
const RECOMMENDED: Label[] = ["TAGS", "SEO TITLE", "SEO DESCRIPTION", "KEY HIGHLIGHTS"];

/**
 * Fixed synonyms ChatGPT commonly uses for each label (deterministic, no guessing). Each maps to
 * the canonical label above.
 */
const ALIASES: Record<string, Label> = {
  "TITLE": "HEADLINE", "NEWS HEADLINE": "HEADLINE", "ARTICLE TITLE": "HEADLINE", "शीर्षक": "HEADLINE", "हेडलाइन": "HEADLINE",
  "NEWS CATEGORY": "CATEGORY", "श्रेणी": "CATEGORY", "कैटेगरी": "CATEGORY",
  "SHORT SUMMARY": "SUMMARY", "EXCERPT": "SUMMARY", "सारांश": "SUMMARY",
  "KEYWORDS": "TAGS", "HASHTAGS": "TAGS", "टैग": "TAGS",
  "META TITLE": "SEO TITLE", "META DESCRIPTION": "SEO DESCRIPTION",
  "BODY": "ARTICLE", "CONTENT": "ARTICLE", "FULL ARTICLE": "ARTICLE", "ARTICLE BODY": "ARTICLE", "NEWS ARTICLE": "ARTICLE", "लेख": "ARTICLE", "समाचार": "ARTICLE",
  "HIGHLIGHTS": "KEY HIGHLIGHTS", "KEY POINTS": "KEY HIGHLIGHTS", "KEY TAKEAWAYS": "KEY HIGHLIGHTS", "मुख्य बातें": "KEY HIGHLIGHTS",
  "SOURCE": "SOURCE NAME", "PUBLISHER": "SOURCE NAME", "स्रोत": "SOURCE NAME",
  "SOURCE LINK": "SOURCE URL", "REFERENCE URL": "SOURCE URL", "REFERENCE LINK": "SOURCE URL", "स्रोत लिंक": "SOURCE URL",
  "IMAGE ALT TEXT": "IMAGE ALT", "ALT TEXT": "IMAGE ALT", "FEATURED IMAGE ALT": "IMAGE ALT", "FEATURED IMAGE ALT TEXT": "IMAGE ALT",
  "WRITER": "AUTHOR", "URL SLUG": "SLUG", "RELATED": "RELATED LINKS",
};
const ALL_LABELS = [...Object.keys(LABELS), ...Object.keys(ALIASES)];
const canonical = (raw: string): Label | null => {
  const key = raw.toUpperCase().replace(/\s+/g, " ").trim();
  return (key in LABELS ? (key as Label) : ALIASES[key]) ?? null;
};
const labelPattern = ALL_LABELS.sort((a, b) => b.length - a.length).map((l) => l.replace(/ /g, "\\s+")).join("|");
// Tolerates ChatGPT markdown such as "**HEADLINE:**", "## ARTICLE:", "HEADLINE: value" or "Title - value".
const LABEL_LINE = new RegExp(`^\\s*(?:#{1,6}\\s*)?[*_]*\\s*(${labelPattern})\\s*[*_]*\\s*(?::|：|\\s[-–—]\\s)\\s*[*_]*\\s*(.*)$`, "iu");
/** A label alone on its line ("## Headline", "**ARTICLE**", "HEADLINE"); its value follows on the next lines. */
const LABEL_ONLY_LINE = new RegExp(`^\\s*(#{1,6}\\s*)?([*_]*)\\s*(${labelPattern})\\s*[*_]*\\s*$`, "iu");

export type NewsParseResult = {
  fields: NewsFields;
  found: Label[];
  errors: FieldIssue[];
  warnings: string[];
};

const unwrap = (value: string) => value.trim().replace(/^[*_"“'`]+|[*_"”'`]+$/g, "").trim();
const singleLine = (lines: string[]) => unwrap(lines.join(" ").replace(/\s+/g, " "));
const block = (lines: string[]) => lines.join("\n").replace(/^\n+|\n+$/g, "").trim();
const bulletText = (line: string) => line.replace(/^\s*(?:[-*•–]|\d+[.)])\s+/, "").trim();

function extractURL(value: string) {
  const markdown = value.match(/\]\((https?:\/\/[^)\s]+)\)/i);
  if (markdown) return markdown[1];
  return value.match(/https?:\/\/[^\s<>()"']+/i)?.[0]?.replace(/[.,;]+$/, "") ?? unwrap(value.replace(/^<|>$/g, ""));
}

export function parseChatGPTNews(raw: string): NewsParseResult {
  const fields = emptyNewsFields();
  const errors: FieldIssue[] = [];
  const warnings: string[] = [];
  let text = raw.replace(/\r\n?/g, "\n");

  const start = text.search(/\[\s*IPOWEB\s+NEWS\s*\]/i);
  const end = text.search(/\[\s*\/\s*IPOWEB\s+NEWS\s*\]/i);
  if (start === -1) warnings.push("[IPOWEB NEWS] start marker not found; parsed the whole text.");
  if (end === -1) warnings.push("[/IPOWEB NEWS] end marker not found; parsed to the end of the text.");
  if (start !== -1) text = text.slice(text.indexOf("]", start) + 1);
  const endInSlice = text.search(/\[\s*\/\s*IPOWEB\s+NEWS\s*\]/i);
  if (endInSlice !== -1) text = text.slice(0, endInSlice);

  const sections = new Map<Label, string[]>();
  let current: Label | null = null;
  for (const line of text.split("\n")) {
    const match = line.match(LABEL_LINE);
    const only = match ? null : line.match(LABEL_ONLY_LINE);
    // Inside the article a plain word such as "Summary" is text; only marked-up labels
    // (## heading, **bold**, ALL CAPS) can start a new section there.
    const markedUp = only && (only[1] || only[2] || only[3] === only[3].toUpperCase());
    const label: Label | null = match ? canonical(match[1]) : only && (current !== "ARTICLE" || markedUp) ? canonical(only[3]) : null;
    // A label starts a new section only the first time it appears, so article text
    // that happens to contain "Summary:" is not split.
    if (label && !sections.has(label)) {
      current = label;
      sections.set(label, match?.[2] ? [match[2]] : []);
      continue;
    }
    if (current) sections.get(current)!.push(line);
  }

  const get = (label: Label) => sections.get(label);
  const found = [...sections.keys()].filter((label) => (get(label) || []).some((l) => l.trim()));

  if (get("HEADLINE")) fields.title = singleLine(get("HEADLINE")!);
  if (get("SUMMARY")) fields.summary = unwrap(block(get("SUMMARY")!));
  if (get("ARTICLE")) fields.content = block(get("ARTICLE")!);
  if (get("SEO TITLE")) fields.seoTitle = singleLine(get("SEO TITLE")!);
  if (get("SEO DESCRIPTION")) fields.seoDescription = singleLine(get("SEO DESCRIPTION")!);
  if (get("SOURCE NAME")) fields.sourceName = singleLine(get("SOURCE NAME")!);
  if (get("SOURCE URL")) fields.sourceUrl = extractURL(singleLine(get("SOURCE URL")!));
  if (get("IMAGE ALT")) fields.featuredImage.alt = singleLine(get("IMAGE ALT")!);
  if (get("AUTHOR")) fields.author = singleLine(get("AUTHOR")!) || fields.author;
  if (get("SLUG")) fields.slug = singleLine(get("SLUG")!).toLowerCase();
  if (get("TAGS")) {
    fields.tags = [...new Set(get("TAGS")!.join(",").split(/[,\n]/).map((t) => unwrap(bulletText(t)).replace(/^#/, "")).filter(Boolean))];
  }
  if (get("KEY HIGHLIGHTS")) {
    fields.highlights = get("KEY HIGHLIGHTS")!.map(bulletText).map(unwrap).filter(Boolean);
  }
  if (get("RELATED LINKS")) {
    for (const line of get("RELATED LINKS")!.map(bulletText).filter(Boolean)) {
      const markdown = line.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      const [label, url] = markdown ? [markdown[1], markdown[2]] : line.split(/\s*\|\s*/);
      if (label && url) fields.relatedLinks.push({ label: unwrap(label), url: url.trim() });
      else warnings.push(`Related link ignored (use "Label | URL"): ${line.slice(0, 80)}`);
    }
  }
  if (get("CATEGORY")) {
    const value = singleLine(get("CATEGORY")!);
    const category = resolveNewsCategory(value);
    if (category) fields.category = category;
    else if (value) errors.push({ field: "category", message: `Unknown category "${value}". Choose one from the list.` });
  }

  for (const label of REQUIRED) {
    if (fields.category === "ipoweb-analysis" && (label === "SOURCE NAME" || label === "SOURCE URL")) continue;
    if (!found.includes(label)) errors.push({ field: LABELS[label], message: `${label} is missing.` });
  }
  for (const label of RECOMMENDED) if (!found.includes(label)) warnings.push(`${label} is missing.`);
  if (fields.sourceUrl && !/^https?:\/\//i.test(fields.sourceUrl)) {
    errors.push({ field: "sourceUrl", message: "SOURCE URL must start with http:// or https://." });
  }
  return { fields, found, errors, warnings };
}
