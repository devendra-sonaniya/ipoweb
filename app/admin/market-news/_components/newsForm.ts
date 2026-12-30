import { DEFAULT_NEWS_AUTHOR, emptyNewsFields, newsRequirementIssues, parseNewsFields, type FieldIssue, type NewsFields, type NewsFieldsInput } from "@/lib/marketNews/schema";
import { editableSeo } from "@/lib/marketNews/seo";

/**
 * Pure form logic for the News Admin editor (one FormState is the single source of truth for
 * inputs, validation, preview and the API payload). Validation reuses the server's
 * parseNewsFields + newsRequirementIssues, so client and server always agree.
 */
export type FormImage = { url: string; alt: string; publicId: string; width: number; height: number };
export type FormState = {
  title: string; slug: string; category: string; summary: string; content: string;
  tagsText: string; highlightsText: string; relatedText: string;
  sourceName: string; sourceUrl: string; author: string; seoTitle: string; seoDescription: string;
  /** Empty = generated automatically on save. Secondary keywords are comma separated. */
  seoPrimaryKeyword: string; seoSecondaryText: string;
  isFeatured: boolean; isBreaking: boolean; image: FormImage;
  /** Selected IPO record ids (optional). */
  relatedIpoIds: string[];
};

/** Articles saved with automatic SEO open with empty SEO inputs (the preview shows the generated values). */
export function fromFields(f: NewsFields): FormState {
  const seo = editableSeo(f);
  return {
    title: f.title, slug: f.slug, category: f.category, summary: f.summary, content: f.content,
    tagsText: f.tags.join(", "), highlightsText: f.highlights.join("\n"),
    relatedText: f.relatedLinks.map((l) => `${l.label} | ${l.url}`).join("\n"),
    sourceName: f.sourceName, sourceUrl: f.sourceUrl, author: f.author || DEFAULT_NEWS_AUTHOR,
    seoTitle: seo.seoTitle, seoDescription: seo.seoDescription, seoPrimaryKeyword: seo.primary, seoSecondaryText: seo.secondary,
    isFeatured: f.isFeatured, isBreaking: f.isBreaking,
    relatedIpoIds: f.relatedIpoIds ?? [], // articles saved before Related IPOs existed
    image: { url: f.featuredImage.url, alt: f.featuredImage.alt, publicId: f.featuredImage.publicId, width: f.featuredImage.width, height: f.featuredImage.height },
  };
}

export function emptyFormState(): FormState {
  return fromFields(emptyNewsFields());
}

export function toInput(s: FormState): { input: NewsFieldsInput; issues: FieldIssue[] } {
  const issues: FieldIssue[] = [];
  const relatedLinks = s.relatedText.split("\n").map((l) => l.trim()).filter(Boolean).flatMap((line, i) => {
    const [label, url] = line.split(/\s*\|\s*/);
    if (!label || !url) { issues.push({ field: "relatedLinks", message: `Related link line ${i + 1} must be "Label | URL".` }); return []; }
    return [{ label, url }];
  });
  return {
    issues,
    input: {
      title: s.title, slug: s.slug, category: s.category as NewsFieldsInput["category"], summary: s.summary, content: s.content,
      tags: s.tagsText.split(",").map((t) => t.trim()).filter(Boolean),
      highlights: s.highlightsText.split("\n").map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim()).filter(Boolean),
      featuredImage: s.image, sourceName: s.sourceName, sourceUrl: s.sourceUrl, author: s.author,
      seoTitle: s.seoTitle, seoDescription: s.seoDescription,
      seoKeywords: { primary: s.seoPrimaryKeyword, secondary: s.seoSecondaryText.split(",").map((k) => k.trim()).filter(Boolean) },
      relatedLinks, relatedIpoIds: s.relatedIpoIds, isFeatured: s.isFeatured, isBreaking: s.isBreaking,
    },
  };
}

/** Everything that blocks saving with this intent, computed from one state snapshot. */
export function validateForm(s: FormState, intent: "draft" | "publish") {
  const { input, issues: lineIssues } = toInput(s);
  const parsed = parseNewsFields(input);
  const schemaIssues: FieldIssue[] = [...lineIssues, ...parsed.issues];
  const requirementIssues = parsed.fields ? newsRequirementIssues(parsed.fields, intent) : [];
  // A malformed value in one field must not hide the other required-field errors.
  const fallback = parsed.fields ? [] : newsRequirementIssues(looseFields(input), intent).filter((r) => !schemaIssues.some((i) => i.field === r.field));
  return { input, fields: parsed.fields, schemaIssues, requirementIssues: [...requirementIssues, ...fallback], blocking: [...schemaIssues, ...requirementIssues, ...fallback] };
}

/** Trimmed view of the raw input for requirement checks when strict parsing failed elsewhere. */
function looseFields(input: NewsFieldsInput): NewsFields {
  const t = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  return {
    ...(input as unknown as NewsFields),
    title: t(input.title), category: t(input.category) as NewsFields["category"], summary: t(input.summary), content: t(input.content),
    sourceName: t(input.sourceName), sourceUrl: t(input.sourceUrl),
    featuredImage: { ...(input.featuredImage as NewsFields["featuredImage"]), url: t(input.featuredImage?.url), alt: t(input.featuredImage?.alt) },
  };
}

const FIELD_OF: Partial<Record<keyof FormState, string>> = { tagsText: "tags", highlightsText: "highlights", relatedText: "relatedLinks", image: "featuredImage" };
/** Server issues are dropped only for the field the admin just edited (others stay visible). */
export function withoutIssuesFor(issues: FieldIssue[], key: keyof FormState) {
  const field = FIELD_OF[key] ?? key;
  return issues.filter((i) => i.field !== field && !i.field.startsWith(`${field}.`));
}

/**
 * "Extract Fields" fills only what the pasted package actually contains; fields the parser did not
 * find keep the admin's current values (previously the whole form was replaced, wiping them).
 */
export function mergeExtracted(current: FormState, extracted: NewsFields, foundFields: readonly string[]): FormState {
  const next = fromFields(extracted);
  const found = new Set(foundFields);
  const take = <K extends keyof FormState>(key: K, field: string): FormState[K] => (found.has(field) && next[key] !== "" ? next[key] : current[key]);
  return {
    ...current,
    title: take("title", "title"), slug: take("slug", "slug"), category: take("category", "category"),
    summary: take("summary", "summary"), content: take("content", "content"),
    tagsText: take("tagsText", "tags"), highlightsText: take("highlightsText", "highlights"), relatedText: take("relatedText", "relatedLinks"),
    sourceName: take("sourceName", "sourceName"), sourceUrl: take("sourceUrl", "sourceUrl"), author: take("author", "author"),
    seoTitle: take("seoTitle", "seoTitle"), seoDescription: take("seoDescription", "seoDescription"),
    image: { ...current.image, alt: found.has("imageAlt") && extracted.featuredImage.alt ? extracted.featuredImage.alt : current.image.alt },
  };
}

/** Uploaded image from the verified server response; the alt text typed meanwhile is kept. */
export const applyUploadedImage = (s: FormState, img: Omit<FormImage, "alt">): FormState => ({ ...s, image: { ...img, alt: s.image.alt } });
export const removeImage = (s: FormState): FormState => ({ ...s, image: { ...s.image, url: "", publicId: "", width: 0, height: 0 } });
export const setImageAlt = (s: FormState, alt: string): FormState => ({ ...s, image: { ...s.image, alt } });
