import { requireAdmin } from "@/lib/adminAuth";
import { boundedJSON } from "@/lib/ipoEngineSecurity";
import { newsFailure, newsJSON, readNewsPayload } from "@/lib/marketNews/api";
import { adminGetNews, applyNewsAction, deleteNews, NEWS_ACTIONS, NewsError, updateNews, type NewsAction } from "@/lib/marketNews/repository";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    await requireAdmin(request);
    return newsJSON({ article: await adminGetNews((await params).id) });
  } catch (error) {
    return newsFailure(error, "admin-get");
  }
}

export async function PUT(request: Request, { params }: Context) {
  try {
    await requireAdmin(request);
    const { fields, intent } = readNewsPayload(await boundedJSON(request, 200_000));
    const article = await updateNews((await params).id, fields, intent);
    return newsJSON({ message: intent === "publish" ? "Published article updated." : "Draft saved.", article });
  } catch (error) {
    return newsFailure(error, "admin-update");
  }
}

/** Quick actions: publish/unpublish, archive/restore, featured and breaking toggles. */
export async function PATCH(request: Request, { params }: Context) {
  try {
    await requireAdmin(request);
    const body = await boundedJSON(request, 2_000);
    if (!NEWS_ACTIONS.includes(body.action as NewsAction)) throw new NewsError("Unknown action.");
    return newsJSON({ article: await applyNewsAction((await params).id, body.action as NewsAction) });
  } catch (error) {
    return newsFailure(error, "admin-action");
  }
}

/** Archives by default; `?permanent=true` deletes the article permanently. */
export async function DELETE(request: Request, { params }: Context) {
  try {
    await requireAdmin(request);
    const { id } = await params;
    if (new URL(request.url).searchParams.get("permanent") === "true") {
      await deleteNews(id);
      return newsJSON({ message: "Article deleted permanently." });
    }
    return newsJSON({ message: "Article archived.", article: await applyNewsAction(id, "archive") });
  } catch (error) {
    return newsFailure(error, "admin-delete");
  }
}
