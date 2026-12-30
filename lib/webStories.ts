/**
 * Published IPOWEB Web Stories for site pages (cards, IPO detail section, homepage row, launcher).
 * Source: MongoDB "web_stories" (published snapshots only) via lib/webStoryStore. This module holds the
 * page-side safety filter: fictional/test slugs, malformed entries and duplicates are always dropped.
 *
 * Types: IPO_AUTO (ipoId = its IPO), NEWS (ipoId = optional related IPO), MANUAL_IMAGE (no IPO).
 * Entries without `type` are IPO_AUTO (stories published before story types existed).
 */
import { MANUAL_CATEGORIES, NEWS_CATEGORIES, type StoryType } from "@/lib/webStoryStore/storyTypes";

export type WebStory = {
  slug: string;
  type?: StoryType;
  /** IPO_AUTO: its IPO record; NEWS: the related IPO (optional); MANUAL_IMAGE: null. */
  ipoId: string | null;
  ipoSlug: string | null;
  /** NEWS: slug of the related Market News article, if any. */
  relatedNewsSlug?: string | null;
  /** IPO_AUTO: the IPO name; other types: the story title. */
  name: string;
  /** IPO_AUTO: MAINBOARD | SME; other types: their category label. */
  category: string;
  url: string;
  poster: string;
  publishedAt: string;
  updatedAt: string;
};

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ID = /^[a-f0-9]{24}$/;
/** Fictional sample/test stories (scripts/web-stories/examples) are never shown, even if stored by mistake. */
export const EXAMPLE_STORY_SLUGS = new Set(["example-tech-limited", "ipoweb-local-test-limited"]);
const POSTER = /^https:\/\/res\.cloudinary\.com\/[a-z0-9_-]+\/image\/upload\/[A-Za-z0-9_\-/.,]+\/ipoweb\/web-stories\/[A-Za-z0-9_\-/.]+\.(?:jpe?g|png|webp)$/i;

export const storyTypeOfCard = (s: Pick<WebStory, "type">): StoryType => s.type ?? "IPO_AUTO";

function isStory(value: unknown): value is WebStory {
  if (!value || typeof value !== "object") return false;
  const s = value as Record<string, unknown>;
  const type = s.type === undefined ? "IPO_AUTO" : s.type;
  const base = typeof s.slug === "string" && SLUG.test(s.slug) && !EXAMPLE_STORY_SLUGS.has(s.slug)
    && typeof s.name === "string" && s.name.trim().length > 1
    && s.url === `/web-stories/${s.slug}` && typeof s.poster === "string" && POSTER.test(s.poster) && !s.poster.includes("..")
    && typeof s.publishedAt === "string" && Number.isFinite(Date.parse(s.publishedAt))
    && typeof s.updatedAt === "string" && Number.isFinite(Date.parse(s.updatedAt));
  if (!base) return false;
  if (type === "IPO_AUTO") return typeof s.ipoId === "string" && ID.test(s.ipoId) && typeof s.ipoSlug === "string" && SLUG.test(s.ipoSlug) && (s.category === "MAINBOARD" || s.category === "SME");
  const linkedIpo = s.ipoId === null || s.ipoId === undefined ? (s.ipoSlug === null || s.ipoSlug === undefined) : typeof s.ipoId === "string" && ID.test(s.ipoId) && typeof s.ipoSlug === "string" && SLUG.test(s.ipoSlug);
  if (type === "NEWS") return linkedIpo && (NEWS_CATEGORIES as readonly unknown[]).includes(s.category) && (s.relatedNewsSlug == null || (typeof s.relatedNewsSlug === "string" && SLUG.test(s.relatedNewsSlug)));
  if (type === "MANUAL_IMAGE") return (s.ipoId === null || s.ipoId === undefined) && (MANUAL_CATEGORIES as readonly unknown[]).includes(s.category);
  return false;
}

/** Valid published stories, newest first (by last update), one per slug. */
export function publishedWebStories(list: unknown): WebStory[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  return list.filter(isStory).filter((s) => (seen.has(s.slug) ? false : (seen.add(s.slug), true)))
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt) || a.slug.localeCompare(b.slug));
}

export const latestWebStories = (limit: number, list: unknown) => publishedWebStories(list).slice(0, Math.max(0, limit));
/** The newest published IPO Auto story of exactly this IPO record (matched by IPO _id), or null. */
export const webStoryForIpo = (ipoId: string, list: unknown) => publishedWebStories(list).find((s) => storyTypeOfCard(s) === "IPO_AUTO" && s.ipoId === ipoId) ?? null;
/** Stories about this IPO record: its IPO Auto story first, then News stories that name it as related IPO. */
export const webStoriesForIpo = (ipoId: string, list: unknown, limit = 4) => {
  const own = publishedWebStories(list).filter((s) => s.ipoId === ipoId);
  return [...own.filter((s) => storyTypeOfCard(s) === "IPO_AUTO"), ...own.filter((s) => storyTypeOfCard(s) !== "IPO_AUTO")].slice(0, limit);
};
/** Stories of the given IPO slugs (e.g. the IPOs listed on the Upcoming page), newest first. */
export const webStoriesForIpoSlugs = (slugs: Iterable<string>, list: unknown, limit = 8) => {
  const wanted = new Set(slugs);
  return publishedWebStories(list).filter((s) => s.ipoSlug !== null && wanted.has(s.ipoSlug)).slice(0, limit);
};
/** News stories linked to one Market News article (shown on that article). */
export const webStoriesForNewsArticle = (slug: string, list: unknown, limit = 4) => publishedWebStories(list).filter((s) => storyTypeOfCard(s) === "NEWS" && s.relatedNewsSlug === slug).slice(0, limit);
/** News stories only (Market News pages). */
export const newsWebStories = (list: unknown, limit = 8) => publishedWebStories(list).filter((s) => storyTypeOfCard(s) === "NEWS").slice(0, limit);
