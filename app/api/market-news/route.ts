import { getNewsCategory } from "@/lib/marketNews/categories";
import { newsFailure } from "@/lib/marketNews/api";
import { getPublishedNewsPage } from "@/lib/marketNews/repository";

export const runtime = "nodejs";

/** Public list of published news. Drafts and archived items are never returned. */
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const category = params.get("category") || undefined;
    if (category && !getNewsCategory(category)) return Response.json({ message: "Unknown category." }, { status: 400 });
    const page = await getPublishedNewsPage({
      category,
      q: params.get("q")?.slice(0, 100) || undefined,
      page: Number(params.get("page")) || 1,
      limit: Number(params.get("limit")) || 12,
    });
    return Response.json(page, { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } });
  } catch (error) {
    return newsFailure(error, "public-list");
  }
}
