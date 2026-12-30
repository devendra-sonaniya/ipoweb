import { requireAdmin } from "@/lib/adminAuth";
import { boundedJSON } from "@/lib/ipoEngineSecurity";
import { storyFailure, storyJSON } from "@/lib/webStoryStore/api";
import { sessionRef } from "@/lib/webStoryStore/audit";
import { StoryError } from "@/lib/webStoryStore/logic";
import { DISCOVER_NOTE, parseApproval } from "@/lib/webStoryStore/quality";
import { loadFontCoverage, productionPublishDeps, sourceReachable } from "@/lib/webStoryStore/publishDeps";
import { adminGetStory, duplicateStory, publishStory, storyQuality, unpublishStory } from "@/lib/webStoryStore/repository";

export const runtime = "nodejs";
export const maxDuration = 60;
type Ctx = { params: Promise<{ id: string }> };

/**
 * { action: "check" }                         quality report (errors / warnings) for the working copy
 * { action: "publish", approval }             approval: { editorial, sourceVerified, acknowledgedWarnings: [codes] }
 * { action: "unpublish" } | { action: "duplicate" }
 */
export async function POST(request: Request, { params }: Ctx) {
  try {
    const session = await requireAdmin(request);
    const actor = sessionRef(session);
    const id = (await params).id;
    const body = await boundedJSON(request, 20_000);
    if (body.action === "check") return storyJSON({ report: await storyQuality(id, { checkSourceUrl: sourceReachable }) });
    if (body.action === "publish") {
      await loadFontCoverage();
      try {
        const { warnings } = await publishStory(id, productionPublishDeps(), undefined, { actor, approval: parseApproval(body.approval) });
        return storyJSON({ story: await adminGetStory(id), message: `Published after editorial approval and every check, including the official AMP validator. ${DISCOVER_NOTE}`, warnings });
      } catch (error) {
        if (error instanceof StoryError && "report" in error) return storyJSON({ message: error.message, issues: error.issues, report: (error as StoryError & { report: unknown }).report }, error.status);
        throw error;
      }
    }
    if (body.action === "unpublish") {
      await unpublishStory(id, { actor });
      return storyJSON({ story: await adminGetStory(id), message: "Unpublished. Removed from public pages and the sitemap." });
    }
    if (body.action === "duplicate") return storyJSON({ id: await duplicateStory(id, { actor }), message: "Duplicate draft created. Give it a unique title before publishing." }, 201);
    throw new StoryError("Unknown action.");
  } catch (error) {
    return storyFailure(error, "action");
  }
}
