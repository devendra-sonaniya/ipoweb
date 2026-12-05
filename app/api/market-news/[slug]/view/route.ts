import { createHash } from "node:crypto";
import { newsFailure, newsJSON } from "@/lib/marketNews/api";
import { incrementNewsViews } from "@/lib/marketNews/repository";

export const runtime = "nodejs";

declare global {
  var __newsViewSeen: Map<string, number> | undefined;
}
const seen = (globalThis.__newsViewSeen ??= new Map());
const WINDOW_MS = 30 * 60_000;

/** Counts one view per visitor per article per 30 minutes (per server instance). */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const now = Date.now();
    if (seen.size > 50_000) for (const [key, at] of seen) if (now - at > WINDOW_MS) seen.delete(key);
    const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
    const key = createHash("sha256").update(`${address}|${slug}`).digest("hex");
    if (now - (seen.get(key) ?? 0) < WINDOW_MS) return newsJSON({ counted: false });
    seen.set(key, now);
    return newsJSON({ counted: await incrementNewsViews(slug) });
  } catch (error) {
    return newsFailure(error, "view");
  }
}
