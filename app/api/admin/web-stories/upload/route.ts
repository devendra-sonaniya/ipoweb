import { requireAdmin } from "@/lib/adminAuth";
import { boundedJSON } from "@/lib/ipoEngineSecurity";
import { storyFailure, storyJSON } from "@/lib/webStoryStore/api";
import { sessionRef } from "@/lib/webStoryStore/audit";
import { createStoryUploadSignature, verifyStoryUpload } from "@/lib/webStoryStore/cloudinary";
import { StoryError } from "@/lib/webStoryStore/logic";
import { logImageUpload } from "@/lib/webStoryStore/repository";
import type { UploadKind } from "@/lib/webStoryStore/storyTypes";

export const runtime = "nodejs";
const KINDS: UploadKind[] = ["background", "manual", "news"];

/**
 * { action: "sign", kind }                       signed direct upload into ipoweb/web-stories/<kind folder>
 * { action: "verify", kind, publicId, storyId }  server check of the stored image (real format, size, dimensions)
 * kind: "background" (IPO slide backgrounds, default) | "manual" | "news".
 */
export async function POST(request: Request) {
  try {
    const session = await requireAdmin(request);
    const body = await boundedJSON(request, 2_000);
    const kind = (body.kind ?? "background") as UploadKind;
    if (!KINDS.includes(kind)) throw new StoryError("Invalid upload type.");
    if (body.action === "sign") return storyJSON(createStoryUploadSignature(Date.now(), kind));
    if (body.action === "verify" && typeof body.publicId === "string") {
      const image = await verifyStoryUpload(body.publicId, kind);
      await logImageUpload(typeof body.storyId === "string" ? body.storyId : null, image.publicId, { actor: sessionRef(session) });
      return storyJSON(image);
    }
    throw new StoryError("Invalid upload request.");
  } catch (error) {
    return storyFailure(error, "upload");
  }
}
