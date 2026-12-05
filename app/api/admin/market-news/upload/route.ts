import { requireAdmin } from "@/lib/adminAuth";
import { boundedJSON } from "@/lib/ipoEngineSecurity";
import { newsFailure, newsJSON } from "@/lib/marketNews/api";
import { createUploadSignature, verifyUploadedImage } from "@/lib/marketNews/cloudinary";
import { NewsError } from "@/lib/marketNews/repository";

export const runtime = "nodejs";

/**
 * { action: "sign" } -> short-lived signed params for a direct browser upload.
 * { action: "verify", publicId } -> server checks real format/size; invalid uploads are deleted.
 */
export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const body = await boundedJSON(request, 2_000);
    if (body.action === "sign") return newsJSON(createUploadSignature());
    if (body.action === "verify" && typeof body.publicId === "string") return newsJSON(await verifyUploadedImage(body.publicId));
    throw new NewsError("Invalid upload request.");
  } catch (error) {
    return newsFailure(error, "admin-upload");
  }
}
