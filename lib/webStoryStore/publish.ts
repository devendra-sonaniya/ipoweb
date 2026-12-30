/**
 * Publish pipeline for a database-backed Web Story. Every check must pass before anything becomes public:
 *   1. input rules (story.mjs validateStoryInput) and no fictional/test slug
 *   2. text fits every phone and the desktop panel (layout-check, real fonts)
 *   3. every character is covered by the bundled fonts
 *   4. poster generated and uploaded
 *   5. the final HTML passes the official AMP validator (errors block publishing)
 * External steps are injected so the pipeline is testable without network, Cloudinary or fonts.
 */
import { renderStoryHtml, posterSvg, validateStoryInput, visibleText } from "@/scripts/web-stories/story.mjs";
import type { StoryInput } from "./model";
import { isFictionalSlug, templateInput } from "./logic";
import { manualProblems, newsProblems, type ManualContent, type NewsContent } from "./storyTypes";
import { manualPoster, newsPages, newsPoster, renderManualStoryHtml, renderNewsStoryHtml } from "./templates";

export const SITE_URL = "https://ipoweb.in";
/** Default slide background (static brand file deployed with the site). */
export const brandBackground = (category: string, n: number) => `/web-stories/_brand/${category === "SME" ? "sme" : "mainboard"}-${n}.webp`;

export type PublishDeps = {
  layoutProblems(input: ReturnType<typeof templateInput>): Promise<string[]>;
  uncovered(text: string): string[];
  renderPoster(svg: string): Promise<Buffer>;
  uploadPoster(jpeg: Buffer, slug: string): Promise<{ url: string; publicId: string | null }>;
  destroyPoster(publicId: string): Promise<void>;
  validateAmp(html: string): Promise<{ errors: string[]; warnings: string[] }>;
  now(): Date;
  /** Text-fit check for News pages ([id, text-layer html]); same fonts and viewports as IPO stories. */
  layoutPageProblems?(pages: [string, string][]): Promise<string[]>;
  /** Reachability of a News source URL (true/false), or null when it could not be checked. */
  checkSourceUrl?(url: string): Promise<boolean | null>;
};

export type PublishResult =
  | { ok: true; html: string; posterUrl: string; posterPublicId: string | null; warnings: string[]; at: Date }
  | { ok: false; errors: string[]; at: Date };

/** Renders the public HTML for an input with final assets (absolute URLs; backgrounds from the brand set unless uploaded). */
export function publicStoryHtml(input: ReturnType<typeof templateInput>, posterUrl: string) {
  const absolute = (path: string) => (path.startsWith("/") ? `${SITE_URL}${path}` : path);
  return renderStoryHtml(input, { assets: { slide: (n: number) => absolute(brandBackground(input.category, n)), poster: posterUrl, posterAbsolute: posterUrl } })
    .replace(/<amp-img src="(\/web-stories\/_brand\/[a-z0-9-]+\.webp)"/g, (_m, p) => `<amp-img src="${SITE_URL}${p}"`);
}

/** Admin preview HTML: noindex, local brand backgrounds, never stored or listed. */
export function previewStoryHtml(input: StoryInput, dates: { publishedAt: Date | null; updatedAt: Date }) {
  const t = templateInput(input, dates);
  return renderStoryHtml(t, { preview: true, assets: { slide: (n: number) => brandBackground(t.category, n), poster: brandBackground(t.category, 1), posterAbsolute: `${SITE_URL}${brandBackground(t.category, 1)}` } });
}

export async function runPublishPipeline(input: StoryInput, publishedAt: Date | null, deps: PublishDeps): Promise<PublishResult> {
  const at = deps.now();
  const t = templateInput(input, { publishedAt, updatedAt: at });
  const fail = (errors: string[]) => ({ ok: false as const, errors, at });
  if (isFictionalSlug(t.slug)) return fail(["Fictional/test stories cannot be published."]);
  const problems = validateStoryInput(t);
  if (problems.length) return fail(problems);
  const layout = await deps.layoutProblems(t);
  if (layout.length) return fail(layout);
  const poster = posterSvg(t);
  const missing = deps.uncovered(visibleText(poster) + " " + visibleText(renderStoryHtml(t)));
  if (missing.length) return fail([`Characters not covered by the story fonts: ${missing.join(" ")}`]);
  const uploaded = await deps.uploadPoster(await deps.renderPoster(poster), t.slug);
  const html = publicStoryHtml(t, uploaded.url);
  const amp = await deps.validateAmp(html);
  if (amp.errors.length) {
    if (uploaded.publicId) await deps.destroyPoster(uploaded.publicId);
    return fail(amp.errors.map((e) => `AMP validator: ${e}`));
  }
  return { ok: true, html, posterUrl: uploaded.url, posterPublicId: uploaded.publicId, warnings: amp.warnings, at };
}

/* ------------------------------ MANUAL_IMAGE and NEWS ------------------------------ */

type ContentStory = { type: "MANUAL_IMAGE" | "NEWS"; slug: string; content: ManualContent | NewsContent; relatedIpo?: { name: string; slug: string } | null };
const newsBackground = (n: number) => `${SITE_URL}${brandBackground("MAINBOARD", n)}`;

/** Public HTML of a Manual/News story. The poster is a Cloudinary 3:4 version of the cover (no extra upload). */
export function contentStoryHtml(story: ContentStory, dates: { publishedAt: Date | null; updatedAt: Date }, preview = false) {
  if (story.type === "MANUAL_IMAGE") return renderManualStoryHtml(story.content as ManualContent, story.slug, dates, { preview });
  return renderNewsStoryHtml(story.content as NewsContent, story.slug, dates, { preview, relatedIpo: story.relatedIpo ?? null, brandBackground: preview ? (n) => brandBackground("MAINBOARD", n) : newsBackground });
}
export const contentPoster = (story: ContentStory) => (story.type === "MANUAL_IMAGE" ? manualPoster(story.content as ManualContent) : newsPoster(story.content as NewsContent));

/** Technical checks for Manual/News stories: completeness, text fit (News), fonts (News), official AMP validator. */
export async function runContentPublishPipeline(story: ContentStory, publishedAt: Date | null, deps: PublishDeps): Promise<PublishResult> {
  const at = deps.now();
  const fail = (errors: string[]) => ({ ok: false as const, errors, at });
  if (isFictionalSlug(story.slug)) return fail(["Fictional/test stories cannot be published."]);
  const problems = story.type === "MANUAL_IMAGE" ? manualProblems(story.content as ManualContent, { forPublish: true }) : newsProblems(story.content as NewsContent, { forPublish: true });
  if (problems.length) return fail(problems);
  const html = contentStoryHtml(story, { publishedAt, updatedAt: at });
  if (story.type === "NEWS") {
    const pages = newsPages(story.content as NewsContent, story.relatedIpo ?? null);
    if (!deps.layoutPageProblems) return fail(["Text-fit check is unavailable."]);
    const layout = await deps.layoutPageProblems(pages);
    if (layout.length) return fail(layout);
    const missing = deps.uncovered(pages.map(([, h]) => visibleText(h)).join(" "));
    if (missing.length) return fail([`Characters not covered by the story fonts: ${missing.join(" ")}`]);
  }
  const amp = await deps.validateAmp(html);
  if (amp.errors.length) return fail(amp.errors.map((e) => `AMP validator: ${e}`));
  return { ok: true, html, posterUrl: contentPoster(story), posterPublicId: null, warnings: amp.warnings, at };
}
