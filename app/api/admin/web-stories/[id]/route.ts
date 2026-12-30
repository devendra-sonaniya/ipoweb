import { requireAdmin } from "@/lib/adminAuth";
import { boundedJSON } from "@/lib/ipoEngineSecurity";
import { storyFailure, storyJSON } from "@/lib/webStoryStore/api";
import { sessionRef } from "@/lib/webStoryStore/audit";
import { adminGetStory, deleteDraftStory, saveStoryDraft } from "@/lib/webStoryStore/repository";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Ctx) {
  try {
    await requireAdmin(request);
    return storyJSON({ story: await adminGetStory((await params).id) });
  } catch (error) {
    return storyFailure(error, "get");
  }
}

/**
 * Save Draft → working copy only (a published story stays as published until Publish).
 * IPO_AUTO: { fields: { …IPO story fields } }. MANUAL_IMAGE / NEWS: { fields: { slug?, content } }.
 */
export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const session = await requireAdmin(request);
    const id = (await params).id;
    const body = await boundedJSON(request, 120_000);
    await saveStoryDraft(id, (body.fields ?? {}) as Record<string, unknown>, { actor: sessionRef(session) });
    return storyJSON({ story: await adminGetStory(id), message: "Draft saved. It is not public." });
  } catch (error) {
    return storyFailure(error, "save");
  }
}

/** Delete Draft: only unpublished drafts (published stories must be unpublished first). */
export async function DELETE(request: Request, { params }: Ctx) {
  try {
    const session = await requireAdmin(request);
    await deleteDraftStory((await params).id, undefined, { actor: sessionRef(session) });
    return storyJSON({ message: "Draft deleted. Its uploaded images were kept in storage." });
  } catch (error) {
    return storyFailure(error, "delete");
  }
}
