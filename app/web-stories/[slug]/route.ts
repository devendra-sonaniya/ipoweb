import { publishedStoryHtml } from "@/lib/webStoryStore/repository";

export const dynamic = "force-dynamic";

/**
 * Public AMP Web Story: the HTML stored at publish time (it passed the official AMP validator).
 * Drafts, unpublished, unknown and test stories return 404 and are never rendered.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  let html: string | null = null;
  try {
    html = await publishedStoryHtml(slug);
  } catch (error) {
    console.error("[web-stories] Unable to load story.", error instanceof Error ? error.name : "Unknown");
    return new Response("Web Story temporarily unavailable.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "60" } });
  }
  if (!html) return new Response("<!doctype html><title>Web Story not found | IPOWEB</title><meta name=\"robots\" content=\"noindex\"><p>Web Story not found. <a href=\"/\">IPOWEB home</a></p>", { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600" } });
}
