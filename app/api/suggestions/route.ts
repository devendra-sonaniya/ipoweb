import { connectToDatabase } from "@/lib/mongodb";
import { createSuggestionHandlers, type StoredSuggestion } from "@/lib/suggestionHandlers";

export const runtime = "nodejs";
const handlers = createSuggestionHandlers(async () => {
  const db = await connectToDatabase();
  return db.collection<StoredSuggestion>("suggestions");
});
export const GET = handlers.GET;
export const POST = handlers.POST;
