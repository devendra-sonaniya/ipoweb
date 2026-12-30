import "server-only";
import { AdminAuthConfigError } from "@/lib/adminAuth";
import { EngineError } from "@/lib/ipoEngineSecurity";
import { ImageStorageError } from "@/lib/marketNews/cloudinary";
import { StoryError } from "./logic";
import { describeError } from "./redact";

const noStore = { "Cache-Control": "no-store" };
export const storyJSON = (body: unknown, status = 200) => Response.json(body, { status, headers: noStore });

/** Safe error responses: known errors keep their message; anything else is generic (no internals leaked). */
export function storyFailure(error: unknown, operation: string) {
  if (error instanceof Response) return error;
  if (error instanceof StoryError) return storyJSON({ message: error.message, issues: error.issues }, error.status);
  if (error instanceof ImageStorageError || error instanceof EngineError) return storyJSON({ message: error.message }, error.status);
  if (error instanceof AdminAuthConfigError) return storyJSON({ message: "Admin login is not configured." }, 503);
  // One plain string (the development log file drops logged objects); secrets are removed first.
  // The response stays generic: internal details are never sent to the browser.
  console.error(`[web-stories] operation=${operation} error=${describeError(error)}`);
  return storyJSON({ message: "Web Stories service is temporarily unavailable." }, 500);
}
