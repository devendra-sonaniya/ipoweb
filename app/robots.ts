import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

/** The Web Stories sitemap is a route (published stories from the database; valid even when empty). */
export const STORIES_SITEMAP_URL = `${SITE_URL}/web-stories/sitemap.xml`;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/"],
    },
    sitemap: [`${SITE_URL}/sitemap.xml`, `${SITE_URL}/news-sitemap.xml`, STORIES_SITEMAP_URL],
    host: SITE_URL,
  };
}
