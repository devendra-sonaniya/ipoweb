import { requireAdmin } from "@/lib/adminAuth";
import { boundedJSON } from "@/lib/ipoEngineSecurity";
import { storyFailure, storyJSON } from "@/lib/webStoryStore/api";
import { sessionRef } from "@/lib/webStoryStore/audit";
import { StoryError } from "@/lib/webStoryStore/logic";
import { adminListStories, createContentStory, createStoryFromIpo } from "@/lib/webStoryStore/repository";

export const runtime = "nodejs";

/** Admin: stories (drafts and published) with counts; ?filter=all|IPO_AUTO|MANUAL_IMAGE|NEWS|draft|published|unpublished&q=&page= */
export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const p = new URL(request.url).searchParams;
    return storyJSON(await adminListStories(undefined, { filter: p.get("filter"), q: p.get("q"), page: p.get("page") }));
  } catch (error) {
    return storyFailure(error, "list");
  }
}

/**
 * Admin: new draft.
 *   { type: "IPO_AUTO", ipoId }              filled from the verified IPO record (also: { ipoId } as before)
 *   { type: "MANUAL_IMAGE", title, category } image-only story, no IPO needed
 *   { type: "NEWS", title, category }         news story, no IPO needed
 */
export async function POST(request: Request) {
  try {
    const session = await requireAdmin(request);
    const actor = sessionRef(session);
    const body = await boundedJSON(request, 2_000);
    const type = body.type ?? "IPO_AUTO";
    if (type === "IPO_AUTO") {
      if (typeof body.ipoId !== "string") throw new StoryError("Select an IPO.");
      return storyJSON({ id: await createStoryFromIpo(body.ipoId, { actor }), message: "Draft created from the IPO record." }, 201);
    }
    if (type === "MANUAL_IMAGE" || type === "NEWS") {
      return storyJSON({ id: await createContentStory(type, { title: body.title, category: body.category }, { actor }), message: "Draft created. It is not public." }, 201);
    }
    throw new StoryError("Unknown story type.");
  } catch (error) {
    return storyFailure(error, "create");
  }
}
