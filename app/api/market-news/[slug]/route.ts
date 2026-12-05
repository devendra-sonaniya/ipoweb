import { newsFailure } from "@/lib/marketNews/api";
import { getPublishedNewsBySlug } from "@/lib/marketNews/repository";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const article = await getPublishedNewsBySlug((await params).slug);
    if (!article) return Response.json({ message: "News article not found." }, { status: 404 });
    return Response.json(article, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
  } catch (error) {
    return newsFailure(error, "public-article");
  }
}
