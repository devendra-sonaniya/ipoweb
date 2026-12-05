import "server-only";
import { createHash } from "node:crypto";
import { ObjectId, type Collection } from "mongodb";
import { NextResponse } from "next/server";
import { MAX_SUGGESTION_REPLIES, validateSuggestion, type PublicReply, type PublicSuggestion, type SuggestionFields } from "@/lib/suggestions";

export type StoredReply = SuggestionFields & { id: string; createdAt: Date };
export type StoredSuggestion = SuggestionFields & { createdAt: Date; replies?: StoredReply[] };
type RateLimitRecord = { count: number; resetAt: number };
declare global {
  var __suggestionRateLimits: Map<string, RateLimitRecord> | undefined;
}
const rateLimits = (globalThis.__suggestionRateLimits ??= new Map());
const publicProjection = {
  name: 1, city: 1, comment: 1, createdAt: 1,
  "replies.id": 1, "replies.name": 1, "replies.city": 1,
  "replies.comment": 1, "replies.createdAt": 1,
};
function publicReply(reply: StoredReply): PublicReply {
  return { id: reply.id, name: reply.name, city: reply.city, comment: reply.comment,
    createdAt: reply.createdAt instanceof Date ? reply.createdAt.toISOString() : "" };
}
function publicSuggestion(record: StoredSuggestion & { _id: ObjectId }): PublicSuggestion {
  return { id: record._id.toHexString(), name: record.name, city: record.city, comment: record.comment,
    createdAt: record.createdAt instanceof Date ? record.createdAt.toISOString() : record._id.getTimestamp().toISOString(),
    replies: (record.replies || []).map(publicReply) };
}
function isRateLimited(request: Request) {
  const now = Date.now();
  for (const [key, value] of rateLimits) if (value.resetAt <= now) rateLimits.delete(key);
  const address = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || request.headers.get("x-real-ip") || "unknown";
  const key = createHash("sha256").update(address).digest("hex");
  const current = rateLimits.get(key) || { count: 0, resetAt: now + 60_000 };
  current.count += 1;
  rateLimits.set(key, current);
  return current.count > 5;
}

async function readBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError("Missing body");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 16_384) {
        await reader.cancel();
        throw new RangeError("Request too large");
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } finally { reader.releaseLock(); }
}

// The collection factory also lets regression tests exercise real handlers in
// isolation without posting test conversations to the public website.
export function createSuggestionHandlers(getCollection: () => Promise<Collection<StoredSuggestion>>) {
  return {
    async GET(request: Request) {
      const cursor = new URL(request.url).searchParams.get("cursor");
      if (cursor && !/^[a-f\d]{24}$/i.test(cursor)) return NextResponse.json({ message: "Invalid cursor." }, { status: 400 });
      try {
        const collection = await getCollection();
        const records = await collection.find(cursor ? { _id: { $lt: new ObjectId(cursor) } } : {}, { projection: publicProjection })
          .sort({ _id: -1 }).limit(21).toArray();
        const page = records.slice(0, 20);
        return NextResponse.json({ suggestions: page.map(publicSuggestion),
          nextCursor: records.length > 20 ? page.at(-1)!._id.toHexString() : null },
          { headers: { "Cache-Control": "no-store" } });
      } catch {
        console.error("Unable to load suggestions.");
        return NextResponse.json({ message: "Unable to load suggestions. Please try again." }, { status: 500 });
      }
    },
    async POST(request: Request) {
      if (isRateLimited(request)) return NextResponse.json({ message: "Too many submissions. Please wait a minute and try again." }, { status: 429, headers: { "Retry-After": "60" } });
      if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
        return NextResponse.json({ message: "Invalid request." }, { status: 415 });
      }
      let body: unknown;
      try { body = await readBody(request); } catch (error) {
        return NextResponse.json({ message: error instanceof RangeError ? "Submission is too large." : "Invalid submission data." }, { status: error instanceof RangeError ? 413 : 400 });
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ message: "Invalid submission data." }, { status: 400 });
      const record = body as Record<string, unknown>;
      if (typeof record.website === "string" && record.website.trim()) return NextResponse.json({ message: "Thank you! Your submission has been received." }, { status: 201 });
      const fields = validateSuggestion(record);
      if (typeof fields === "string") return NextResponse.json({ message: fields }, { status: 400 });
      if (record.parentId !== undefined && (typeof record.parentId !== "string" || !/^[a-f\d]{24}$/i.test(record.parentId))) {
        return NextResponse.json({ message: "Invalid suggestion." }, { status: 400 });
      }
      try {
        const collection = await getCollection();
        const createdAt = new Date();
        if (typeof record.parentId === "string") {
          const reply: StoredReply = { ...fields, id: new ObjectId().toHexString(), createdAt };
          const _id = new ObjectId(record.parentId);
          // Atomic append preserves concurrent replies. Legacy documents need no migration.
          const result = await collection.updateOne({ _id, [`replies.${MAX_SUGGESTION_REPLIES - 1}`]: { $exists: false } }, { $push: { replies: reply } });
          if (!result.matchedCount) {
            const exists = await collection.findOne({ _id }, { projection: { _id: 1 } });
            return NextResponse.json({ message: exists ? "This suggestion has reached its reply limit." : "Suggestion not found." }, { status: exists ? 409 : 404 });
          }
          return NextResponse.json({ message: "Your reply has been posted.", reply: publicReply(reply) }, { status: 201 });
        }
        const suggestion: StoredSuggestion = { ...fields, createdAt };
        const { insertedId } = await collection.insertOne(suggestion);
        return NextResponse.json({ message: "Thank you! Your suggestion has been submitted.", suggestion: publicSuggestion({ ...suggestion, _id: insertedId }) }, { status: 201 });
      } catch {
        console.error("Unable to save suggestion submission.");
        return NextResponse.json({ message: "Unable to submit your message. Please try again." }, { status: 500 });
      }
    },
  };
}
