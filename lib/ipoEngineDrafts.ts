import "server-only";
import { ObjectId } from "mongodb";
import { connectToDatabase } from "./mongodb";
import type { EngineResult } from "./ipoEngine";
import { type EngineFields } from "./ipoEngineValidation";
import type { ChatConflict, ChatSourceLink } from "./ipoChat";

export type EngineDraft = EngineResult & { _id: ObjectId; expiresAt: Date; createdAt: Date; targetId: ObjectId | null; targetUpdatedAt: Date | null; reservedId: ObjectId; original: EngineFields; savedId?: string; sourceLinks?: ChatSourceLink[]; protectedFields?: string[]; conflicts?: ChatConflict[] };
export async function engineDrafts() {
  const db = await connectToDatabase();
  const collection = db.collection<EngineDraft>("ipo_ai_drafts");
  await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  return collection;
}
