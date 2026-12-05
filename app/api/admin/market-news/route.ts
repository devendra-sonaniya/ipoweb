import { requireAdmin } from "@/lib/adminAuth";
import { boundedJSON } from "@/lib/ipoEngineSecurity";
import { newsFailure, newsJSON, readNewsPayload } from "@/lib/marketNews/api";
import { adminListNews, createNews } from "@/lib/marketNews/repository";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const params = new URL(request.url).searchParams;
    return newsJSON(await adminListNews({
      q: params.get("q") || undefined,
      status: params.get("status") || undefined,
      category: params.get("category") || undefined,
      page: Number(params.get("page")) || 1,
    }));
  } catch (error) {
    return newsFailure(error, "admin-list");
  }
}

export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const { fields, intent } = readNewsPayload(await boundedJSON(request, 200_000));
    return newsJSON({ message: intent === "publish" ? "Article published." : "Draft saved.", article: await createNews(fields, intent) }, 201);
  } catch (error) {
    return newsFailure(error, "admin-create");
  }
}
