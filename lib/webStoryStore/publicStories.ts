import "server-only";
import { publishedWebStories, type WebStory } from "@/lib/webStories";
import { cachedPublishedStoryCards } from "./repository";

/** Published stories for site pages. A database problem hides story sections instead of breaking the page. */
export async function getPublishedStories(): Promise<WebStory[]> {
  try {
    return publishedWebStories(await cachedPublishedStoryCards());
  } catch (error) {
    console.error("[web-stories] Unable to load published stories.", error instanceof Error ? error.name : "Unknown");
    return [];
  }
}
