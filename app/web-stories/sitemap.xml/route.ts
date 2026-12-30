import { publishedStoryCards } from "@/lib/webStoryStore/repository";
import { publishedWebStories } from "@/lib/webStories";

export const dynamic = "force-dynamic";

const xml = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Web Stories sitemap: published stories only (valid, empty <urlset> when there are none). */
export async function GET() {
  let stories: ReturnType<typeof publishedWebStories> = [];
  try {
    stories = publishedWebStories(await publishedStoryCards());
  } catch (error) {
    console.error("[web-stories] Unable to build the stories sitemap.", error instanceof Error ? error.name : "Unknown");
  }
  const body = stories.map((s) => `<url><loc>https://ipoweb.in${xml(s.url)}</loc><lastmod>${xml(new Date(s.updatedAt).toISOString())}</lastmod></url>`).join("\n");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}${body ? "\n" : ""}</urlset>\n`, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=300" },
  });
}
