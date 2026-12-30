import { getRecentPublishedNews } from "@/lib/marketNews/repository";
import { buildNewsSitemapXml, NEWS_SITEMAP_WINDOW_MS } from "@/lib/marketNews/newsSitemap";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

/** Google News sitemap: published Market News from the last 2 days only (empty <urlset> when none). */
export async function GET() {
  const now = new Date();
  let items: Awaited<ReturnType<typeof getRecentPublishedNews>> = [];
  try {
    items = await getRecentPublishedNews(new Date(now.getTime() - NEWS_SITEMAP_WINDOW_MS));
  } catch (error) {
    console.error("Unable to build the Google News sitemap.", error);
  }
  return new Response(buildNewsSitemapXml(items, SITE_URL, now), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=300" },
  });
}
