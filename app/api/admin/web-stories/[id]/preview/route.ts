import { requireAdmin } from "@/lib/adminAuth";
import { storyFailure } from "@/lib/webStoryStore/api";
import { contentStoryHtml, previewStoryHtml } from "@/lib/webStoryStore/publish";
import { adminPreviewSource } from "@/lib/webStoryStore/repository";

export const runtime = "nodejs";

/** Admin preview of the working copy (any story type): noindex, not cached, never stored or listed. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin(request);
    const src = await adminPreviewSource((await params).id);
    const dates = { publishedAt: src.publishedAt, updatedAt: src.updatedAt };
    const html = src.type === "IPO_AUTO"
      ? previewStoryHtml(src.input!, dates)
      : src.content && (src.type === "NEWS" || (src.content as { slides: unknown[] }).slides.length)
        ? contentStoryHtml({ type: src.type, slug: src.slug, content: src.content, relatedIpo: src.relatedIpo }, dates, true)
        : `<!doctype html><meta name="robots" content="noindex, nofollow"><title>Preview</title><body style="font-family:sans-serif;display:grid;place-items:center;height:100vh;margin:0;background:#0f172a;color:#cbd5e1"><p>Upload at least one image to preview this story.</p></body>`;
    return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
  } catch (error) {
    return storyFailure(error, "preview");
  }
}
