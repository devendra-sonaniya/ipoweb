import "server-only";
import { timingSafeEqual } from "node:crypto";
import { connectToDatabase } from "./mongodb";

export class EngineError extends Error { constructor(message: string, public status = 400) { super(message); } }
export function authorizeEngine(request: Request, variable = "ADMIN_API_KEY") {
  const secret = process.env[variable];
  if (!secret) throw new EngineError("Service authentication is not configured.", 503);
  const supplied = request.headers.get("authorization")?.replace(/^Bearer /, "") || "";
  const a = Buffer.from(secret), b = Buffer.from(supplied);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new EngineError("Unauthorized.", 401);
}
export async function engineRateLimit() {
  const db = await connectToDatabase();
  const collection = db.collection<{ _id: string; count: number; expiresAt: Date }>("ipo_ai_limits");
  await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  const bucket = Math.floor(Date.now() / 3_600_000);
  const result = await collection.findOneAndUpdate({ _id: `admin:${bucket}` }, { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 2) * 3_600_000) } }, { upsert: true, returnDocument: "after" });
  if (!result || result.count > 20) throw new EngineError("AI rate limit reached. Try again next hour.", 429);
}
export async function boundedJSON(request: Request, max = 400_000): Promise<Record<string, unknown>> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new EngineError("Expected application/json.", 415);
  if (Number(request.headers.get("content-length")) > max) throw new EngineError("Request too large.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new EngineError("Missing request body.");
  const chunks: Uint8Array[] = []; let size = 0;
  try { while (true) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > max) { await reader.cancel(); throw new EngineError("Request too large.", 413); } chunks.push(value); } } finally { reader.releaseLock(); }
  try { const value = JSON.parse(Buffer.concat(chunks).toString("utf8")); if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(); return value; } catch { throw new EngineError("Invalid JSON object."); }
}
export function engineFailure(error: unknown, operation: string) {
  const status = error instanceof EngineError ? error.status : 503;
  console.error("[ipo-engine]", { operation, timestamp: new Date().toISOString(), status, errorType: error instanceof Error ? error.name : "Unknown" });
  return Response.json({ message: error instanceof EngineError ? error.message : "Service temporarily unavailable. No save was confirmed." }, { status, headers: { "Cache-Control": "no-store" } });
}
