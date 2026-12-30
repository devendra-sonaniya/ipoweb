/**
 * Story types for IPOWEB Web Stories (pure; safe for admin client components and tests).
 *
 *   IPO_AUTO      six-slide story from a verified IPO record (the original workflow; `input` in the document)
 *   MANUAL_IMAGE  1–20 uploaded images, one per slide; no IPO, article or slide text needed (`content`)
 *   NEWS          editorial slides with mandatory source attribution; no IPO needed (`content`)
 *
 * Documents written before story types existed have no `storyType` and are read as IPO_AUTO (no migration).
 */
export const STORY_TYPES = ["IPO_AUTO", "MANUAL_IMAGE", "NEWS"] as const;
export type StoryType = (typeof STORY_TYPES)[number];
export const STORY_TYPE_LABELS: Record<StoryType, string> = { IPO_AUTO: "IPO Auto", MANUAL_IMAGE: "Manual Image", NEWS: "News" };
export const storyTypeOf = (doc: { storyType?: unknown }): StoryType =>
  (STORY_TYPES as readonly unknown[]).includes(doc.storyType) ? (doc.storyType as StoryType) : "IPO_AUTO";

export const NEWS_CATEGORIES = ["Breaking IPO News", "IPO News", "Stock Market News", "Company News", "Financial News", "Regulatory News", "Market Intelligence"] as const;
export const MANUAL_CATEGORIES = ["IPO Update", "IPO Explainer", "Stock Market", "Company", "Personal Finance", "Market Intelligence"] as const;

export const MANUAL_LIMITS = { minSlides: 1, maxSlides: 20, title: 90, description: 300, alt: 140, seoTitle: 110, seoDescription: 300, ctaLabel: 40 } as const;
export const NEWS_LIMITS = { headline: 90, summary: 300, minSlides: 2, maxSlides: 8, heading: 80, text: 280, sourceName: 80, seoTitle: 110, seoDescription: 300 } as const;
/** Image rules shared by the upload check (server) and the editors (client). */
export const IMAGE_RULES = { minShortSide: 720, recommended: { width: 1080, height: 1920 }, ratio: 9 / 16, ratioTolerance: 0.04, formats: ["jpg", "jpeg", "png", "webp"], mimeTypes: ["image/jpeg", "image/png", "image/webp"] } as const;

export type ImageFit = "cover" | "contain";
/** An image stored in IPOWEB's Cloudinary web-stories folder (verified on upload). */
export type StoryImage = { url: string; publicId: string; width: number; height: number; fit: ImageFit; alt: string | null };

export type ManualContent = {
  title: string;
  category: string;
  description: string | null;
  destinationUrl: string | null;
  destinationLabel: string | null;
  /** Index of the slide used as cover/poster (default: first slide). */
  coverIndex: number;
  seoTitle: string | null;
  seoDescription: string | null;
  slides: StoryImage[];
};

export type NewsSlide = { heading: string; text: string; image: StoryImage | null };
export type NewsContent = {
  headline: string;
  category: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  /** https://ipoweb.in/market-news/<slug> (optional; the story never depends on a Market News record). */
  relatedNewsUrl: string | null;
  /** YYYY-MM-DD: the date the news was published by the source. */
  publicationDate: string;
  cover: StoryImage | null;
  slides: NewsSlide[];
  seoTitle: string | null;
  seoDescription: string | null;
  /** Optional related IPO (record id); name/slug are resolved by the server. */
  relatedIpoId: string | null;
};

export const emptyManualContent = (title: string, category: string): ManualContent => ({ title, category, description: null, destinationUrl: null, destinationLabel: null, coverIndex: 0, seoTitle: null, seoDescription: null, slides: [] });
export const emptyNewsContent = (headline: string, category: string): NewsContent => ({ headline, category, summary: "", sourceName: "", sourceUrl: "", relatedNewsUrl: null, publicationDate: "", cover: null, slides: [], seoTitle: null, seoDescription: null, relatedIpoId: null });

/* ------------------------------ helpers ------------------------------ */

export const STORY_IMAGE_ROOT = "ipoweb/web-stories";
export type UploadKind = "background" | "manual" | "news";
export const UPLOAD_FOLDERS: Record<UploadKind, string> = { background: `${STORY_IMAGE_ROOT}/backgrounds`, manual: `${STORY_IMAGE_ROOT}/manual`, news: `${STORY_IMAGE_ROOT}/news` };
const CLOUDINARY_IMAGE = /^https:\/\/res\.cloudinary\.com\/([a-z0-9_-]+)\/image\/upload\/(?:[A-Za-z0-9_\-,.]+\/)*?(?:v\d+\/)?(ipoweb\/web-stories\/[A-Za-z0-9_\-/]+)\.(jpe?g|png|webp)$/i;

/** True when `url` is the stored Cloudinary file of `publicId` inside the given web-stories folder. */
export function isStoredStoryImage(image: unknown, kind: UploadKind): image is StoryImage {
  if (!image || typeof image !== "object") return false;
  const i = image as Record<string, unknown>;
  if (typeof i.url !== "string" || typeof i.publicId !== "string" || i.url.includes("..")) return false;
  const m = CLOUDINARY_IMAGE.exec(i.url);
  return Boolean(m) && m![2] === i.publicId && i.publicId.startsWith(`${UPLOAD_FOLDERS[kind]}/`)
    && Number.isInteger(i.width) && Number.isInteger(i.height) && (i.width as number) > 0 && (i.height as number) > 0
    && (i.fit === "cover" || i.fit === "contain") && (i.alt === null || typeof i.alt === "string");
}

/** Cloudinary delivery variant (the stored original is never changed). */
export function imageVariant(url: string, transformation: string) {
  return url.replace(/\/image\/upload\/(?:v\d+\/)?/, (m) => `/image/upload/${transformation}/${m.slice("/image/upload/".length)}`);
}
/** Display versions: "cover" fills the 9:16 frame (smart crop); "contain" shows the whole image, never cut. */
export const slideImageUrl = (img: StoryImage) => imageVariant(img.url, img.fit === "cover" ? "c_fill,g_auto,w_1080,h_1920,q_auto" : "c_limit,w_1080,h_1920,q_auto");
export const blurredBackdropUrl = (img: StoryImage) => imageVariant(img.url, "c_fill,g_auto,w_540,h_960,e_blur:1200,q_auto:low");
/** 3:4 poster (Search/Discover thumbnail) from an uploaded image: 960×1280, smart crop. */
export const posterFromImage = (img: StoryImage) => imageVariant(img.url, "c_fill,g_auto,w_960,h_1280,q_auto");

export type AspectInfo = { ratio: number; isPortrait916: boolean; lowResolution: boolean; message: string | null };
/** Aspect/resolution assessment used for warnings and the editor's Fit/Crop advice. */
export function assessImage(width: number, height: number): AspectInfo {
  const ratio = width / height;
  const isPortrait916 = Math.abs(ratio - IMAGE_RULES.ratio) <= IMAGE_RULES.ratioTolerance;
  const lowResolution = Math.min(width, height) < IMAGE_RULES.minShortSide;
  const message = lowResolution ? `Low resolution (${width}×${height}); at least ${IMAGE_RULES.minShortSide}px on the short side is required.`
    : isPortrait916 ? null
    : `Not 9:16 (${width}×${height}). Choose "Fit" to show the whole image, or "Crop" to fill the screen (edges may be cut).`;
  return { ratio, isPortrait916, lowResolution, message };
}

const HTTPS_URL = /^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?::\d+)?(?:\/[^\s"'<>]*)?$/;
export const isHttpsUrl = (v: unknown): v is string => {
  if (typeof v !== "string" || v.length > 500 || !HTTPS_URL.test(v)) return false;
  try { return new URL(v).protocol === "https:"; } catch { return false; }
};
export const isIpowebUrl = (v: unknown): v is string => isHttpsUrl(v) && /^https:\/\/ipoweb\.in(?:\/|$)/.test(v) && !v.includes("..");
const NEWS_URL = /^https:\/\/ipoweb\.in\/market-news\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/;
/** Slug of an IPOWEB Market News article URL, or null. */
export const marketNewsSlug = (v: unknown) => (typeof v === "string" ? NEWS_URL.exec(v)?.[1] ?? null : null);
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/* ------------------------------ structure checks ------------------------------ */

/**
 * Manual story problems. `forPublish: false` (Save Draft) checks only structure, limits and safety, so an
 * incomplete draft can be saved; `forPublish: true` also requires everything a published story needs.
 */
export function manualProblems(c: ManualContent, { forPublish }: { forPublish: boolean }) {
  const p: string[] = [];
  const L = MANUAL_LIMITS;
  if (!c || typeof c !== "object") return ["Invalid story content."];
  if (str(c.title).length > L.title) p.push(`Story title: at most ${L.title} characters.`);
  if (forPublish && str(c.title).length < 5) p.push("Story title is required (at least 5 characters).");
  if (!(MANUAL_CATEGORIES as readonly string[]).includes(c.category)) p.push("Choose a story category.");
  if (c.description !== null && str(c.description).length > L.description) p.push(`Description: at most ${L.description} characters.`);
  if (c.seoTitle !== null && str(c.seoTitle).length > L.seoTitle) p.push(`SEO title: at most ${L.seoTitle} characters.`);
  if (c.seoDescription !== null && str(c.seoDescription).length > L.seoDescription) p.push(`SEO description: at most ${L.seoDescription} characters.`);
  if (c.destinationUrl !== null && !isHttpsUrl(c.destinationUrl)) p.push("Destination URL must be a full https:// link.");
  if (c.destinationLabel !== null && str(c.destinationLabel).length > L.ctaLabel) p.push(`Destination button label: at most ${L.ctaLabel} characters.`);
  if (!Array.isArray(c.slides)) return [...p, "Slides are missing."];
  if (c.slides.length > L.maxSlides) p.push(`At most ${L.maxSlides} images (one per slide).`);
  if (forPublish && c.slides.length < L.minSlides) p.push("Upload at least one image.");
  c.slides.forEach((s, i) => {
    if (!isStoredStoryImage(s, "manual")) p.push(`Slide ${i + 1}: the image is not a verified IPOWEB upload.`);
    else if (s.alt !== null && s.alt.length > L.alt) p.push(`Slide ${i + 1}: image description at most ${L.alt} characters.`);
  });
  if (!Number.isInteger(c.coverIndex) || c.coverIndex < 0 || (c.slides.length > 0 && c.coverIndex >= c.slides.length)) p.push("Choose a cover image from the uploaded slides.");
  return p;
}

export function newsProblems(c: NewsContent, { forPublish }: { forPublish: boolean }) {
  const p: string[] = [];
  const L = NEWS_LIMITS;
  if (!c || typeof c !== "object") return ["Invalid story content."];
  if (str(c.headline).length > L.headline) p.push(`Headline: at most ${L.headline} characters.`);
  if (forPublish && str(c.headline).length < 10) p.push("Headline is required (at least 10 characters).");
  if (!(NEWS_CATEGORIES as readonly string[]).includes(c.category)) p.push("Choose a news category.");
  if (str(c.summary).length > L.summary) p.push(`Summary: at most ${L.summary} characters.`);
  if (forPublish && str(c.summary).length < 30) p.push("Short summary is required (at least 30 characters).");
  if (str(c.sourceName).length > L.sourceName) p.push(`Source name: at most ${L.sourceName} characters.`);
  if (forPublish && !str(c.sourceName)) p.push("News source is required (who reported or announced it).");
  if (str(c.sourceUrl) && !isHttpsUrl(c.sourceUrl)) p.push("Source URL must be a full https:// link to the original source.");
  if (forPublish && !str(c.sourceUrl)) p.push("Source URL is required.");
  if (c.relatedNewsUrl !== null && !marketNewsSlug(c.relatedNewsUrl)) p.push("Related Market News URL must look like https://ipoweb.in/market-news/<article-slug>.");
  if (str(c.publicationDate) && !isDate(c.publicationDate)) p.push("Publication date must be a valid date (YYYY-MM-DD).");
  if (forPublish && !str(c.publicationDate)) p.push("Publication date is required.");
  if (c.cover !== null && !isStoredStoryImage(c.cover, "news")) p.push("Cover image is not a verified IPOWEB upload.");
  if (forPublish && !c.cover) p.push("A relevant cover image is required.");
  if (c.seoTitle !== null && str(c.seoTitle).length > L.seoTitle) p.push(`SEO title: at most ${L.seoTitle} characters.`);
  if (c.seoDescription !== null && str(c.seoDescription).length > L.seoDescription) p.push(`SEO description: at most ${L.seoDescription} characters.`);
  if (c.relatedIpoId !== null && !/^[a-f0-9]{24}$/.test(String(c.relatedIpoId))) p.push("Related IPO is invalid.");
  if (!Array.isArray(c.slides)) return [...p, "Slides are missing."];
  if (c.slides.length > L.maxSlides) p.push(`At most ${L.maxSlides} story slides.`);
  if (forPublish && c.slides.length < L.minSlides) p.push(`Add at least ${L.minSlides} story slides (key points of the news).`);
  c.slides.forEach((s, i) => {
    const n = `Slide ${i + 2}`;
    if (!s || typeof s !== "object") { p.push(`${n}: invalid slide.`); return; }
    if (str(s.heading).length > L.heading) p.push(`${n}: heading at most ${L.heading} characters.`);
    if (str(s.text).length > L.text) p.push(`${n}: text at most ${L.text} characters.`);
    if (forPublish && (!str(s.heading) || !str(s.text))) p.push(`${n}: heading and text are required.`);
    if (s.image !== null && !isStoredStoryImage(s.image, "news")) p.push(`${n}: the image is not a verified IPOWEB upload.`);
  });
  return p;
}

/** Normalises admin input to the stored shape (trims text, blank → null). Throws nothing; checks run afterwards. */
export function normaliseManual(raw: unknown): ManualContent {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const opt = (v: unknown) => (str(v) ? str(v) : null);
  const slides = Array.isArray(r.slides) ? r.slides.map((s) => {
    const o = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
    return { url: str(o.url), publicId: str(o.publicId), width: Number(o.width), height: Number(o.height), fit: o.fit === "contain" ? "contain" : "cover", alt: opt(o.alt) } as StoryImage;
  }) : [];
  return { title: str(r.title), category: str(r.category), description: opt(r.description), destinationUrl: opt(r.destinationUrl), destinationLabel: opt(r.destinationLabel), coverIndex: Number.isInteger(r.coverIndex) ? (r.coverIndex as number) : 0, seoTitle: opt(r.seoTitle), seoDescription: opt(r.seoDescription), slides };
}

export function normaliseNews(raw: unknown): NewsContent {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const opt = (v: unknown) => (str(v) ? str(v) : null);
  const image = (v: unknown): StoryImage | null => {
    if (!v || typeof v !== "object") return null;
    const o = v as Record<string, unknown>;
    return { url: str(o.url), publicId: str(o.publicId), width: Number(o.width), height: Number(o.height), fit: o.fit === "contain" ? "contain" : "cover", alt: opt(o.alt) };
  };
  const slides = Array.isArray(r.slides) ? r.slides.map((s) => {
    const o = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
    return { heading: str(o.heading), text: str(o.text), image: image(o.image) };
  }) : [];
  return { headline: str(r.headline), category: str(r.category), summary: str(r.summary), sourceName: str(r.sourceName), sourceUrl: str(r.sourceUrl), relatedNewsUrl: opt(r.relatedNewsUrl), publicationDate: str(r.publicationDate), cover: image(r.cover), slides, seoTitle: opt(r.seoTitle), seoDescription: opt(r.seoDescription), relatedIpoId: opt(r.relatedIpoId) };
}
