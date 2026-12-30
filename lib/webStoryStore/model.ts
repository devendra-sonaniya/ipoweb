/**
 * Database-backed IPO Web Stories (MongoDB collection "web_stories").
 *
 * One document per story. `input` is the working copy the admin edits (story.mjs input shape).
 * `published` is the snapshot that passed every check (layout, fonts, official AMP validator) and is
 * the ONLY thing public pages ever read. Saving a draft never touches `published`; unpublishing
 * removes it. Dates: `publishedAt` is set once (first publish) and kept; `lastPublishedAt` and
 * `updatedAt` move.
 */
import type { ObjectId } from "mongodb";
import type { ManualContent, NewsContent, StoryType } from "./storyTypes";

export const STORIES_COLLECTION = "web_stories";
export const STORIES_CACHE_TAG = "web-stories";
export const AUDIT_COLLECTION = "web_story_audit";
export const STORY_CATEGORIES = ["MAINBOARD", "SME"] as const;
export type StoryCategory = (typeof STORY_CATEGORIES)[number];

export type StorySlideInput = { kicker?: string | null; heading?: string | null; text?: string | null; cta_label?: string | null; cta_href?: string | null; background?: string | null };

/** The template input (scripts/web-stories/story.mjs), without the dates the store manages. */
export type StoryInput = {
  name: string;
  category: StoryCategory;
  slug: string;
  ipo_page_slug: string | null;
  exchange: string | null;
  price_band: { min: number; max: number } | null;
  lot_size: number | null;
  issue_size_cr: number | null;
  gmp: { value: number; as_of: string } | null;
  subscription_total: { times: number; as_of: string | null } | null;
  dates: { open: string | null; close: string | null; allotment: string | null; refund?: string | null; listing: string | null };
  allotment_url: string | null;
  overview: string | null;
  headline: string | null;
  seo_title: string | null;
  seo_description: string | null;
  slides: (StorySlideInput | null)[] | null;
};

export type StoryStatus = "draft" | "published";

/**
 * Published snapshot. IPO_AUTO keeps `input` (as before); MANUAL_IMAGE/NEWS keep `content`.
 * `title`/`category` are stored for site cards (older IPO snapshots lack them; cards fall back to input).
 */
export type PublishedSnapshot = {
  html: string; posterUrl: string; posterPublicId: string | null; validatedAt: Date;
  input?: StoryInput; content?: ManualContent | NewsContent; title?: string; category?: string;
};

/** Editorial approval recorded at publish time (session reference only; see audit.ts). */
export type StoryApproval = { at: Date; sessionRef: string | null; acknowledgedWarnings: string[]; sourceVerified: boolean };

export type WebStoryDocument = {
  /** Missing on documents created before story types existed: read as IPO_AUTO (storyTypeOf). */
  storyType?: StoryType;
  slug: string;
  /** IPO_AUTO: the IPO record. Other types: null (no IPO dependency). */
  ipoId: ObjectId | null;
  ipoSlug: string | null;
  status: StoryStatus;
  /** IPO_AUTO working copy. */
  input?: StoryInput;
  /** MANUAL_IMAGE / NEWS working copy. */
  content?: ManualContent | NewsContent;
  published: PublishedSnapshot | null;
  publishedAt: Date | null;
  lastPublishedAt: Date | null;
  lastValidation: { ok: boolean; at: Date; errors: string[] } | null;
  createdAt: Date;
  updatedAt: Date;
  /** Session references (hash of the admin session id; IPOWEB has one shared admin login, so not a person). */
  createdBy?: string | null;
  updatedBy?: string | null;
  publishedBy?: string | null;
  /** NEWS: source attribution (copied from content for queries). */
  sourceName?: string | null;
  sourceUrl?: string | null;
  /** NEWS: optional related IPO (resolved from the IPO record) and Market News article. */
  relatedIpo?: { id: ObjectId; slug: string; name: string } | null;
  relatedNewsSlug?: string | null;
  approval?: StoryApproval | null;
};

/** Admin list row (no HTML). */
export type StorySummary = {
  id: string; slug: string; storyType: StoryType; ipoSlug: string | null; name: string; category: string; categoryLabel: string; status: StoryStatus;
  hasUnpublishedChanges: boolean; wasPublished: boolean; coverUrl: string | null; slideCount: number;
  publishedAt: string | null; lastPublishedAt: string | null; updatedAt: string; createdAt: string;
  createdBy: string | null; updatedBy: string | null; publishedBy: string | null;
  lastValidation: { ok: boolean; at: string; errors: string[] } | null;
};
