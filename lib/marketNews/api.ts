import "server-only";
import { EngineError } from "@/lib/ipoEngineSecurity";
import { ImageStorageError } from "./cloudinary";
import { NewsError } from "./repository";
import { parseNewsFields } from "./schema";

const noStore = { "Cache-Control": "no-store" };

export function newsJSON(body: unknown, status = 200) {
  return Response.json(body, { status, headers: noStore });
}

/** Safe error responses: known errors keep their message, everything else is generic. */
export function newsFailure(error: unknown, operation: string) {
  if (error instanceof NewsError) return newsJSON({ message: error.message, issues: error.issues }, error.status);
  if (error instanceof ImageStorageError || error instanceof EngineError) return newsJSON({ message: error.message }, error.status);
  console.error("[market-news]", { operation, errorType: error instanceof Error ? error.name : "Unknown" });
  return newsJSON({ message: "Market News service is temporarily unavailable." }, 500);
}

export function readNewsPayload(body: Record<string, unknown>) {
  const intent = body.intent === "publish" ? "publish" : body.intent === "draft" ? "draft" : null;
  if (!intent) throw new NewsError("Choose Save Draft or Publish.");
  const parsed = parseNewsFields(body.fields);
  if (!parsed.fields) throw new NewsError("Correct the highlighted fields.", 422, parsed.issues);
  return { intent, fields: parsed.fields } as const;
}
