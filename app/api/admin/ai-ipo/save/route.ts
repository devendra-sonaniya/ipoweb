import { requireAdmin } from "@/lib/adminAuth";
import { MongoServerError, ObjectId } from "mongodb";
import { engineDrafts } from "@/lib/ipoEngineDrafts";
import { boundedJSON, EngineError, engineFailure } from "@/lib/ipoEngineSecurity";
import { datedStatus, ipoNamePattern, reviewedEvidence, validateEngineFields } from "@/lib/ipoEngineValidation";
import { createIPOSlug, getIPOsCollection } from "@/lib/ipoRepository";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const body = await boundedJSON(request);
    if (body.reviewed !== true) throw new EngineError("Review the draft before VERIFY & SAVE.");
    if (typeof body.draftId !== "string" || !/^[a-f0-9]{24}$/.test(body.draftId)) throw new EngineError("Invalid draft.");
    const drafts = await engineDrafts();
    const draft = await drafts.findOne({ _id: new ObjectId(body.draftId), expiresAt: { $gt: new Date() } });
    if (!draft) throw new EngineError("Draft expired. Generate a new preview.", 404);
    if (draft.savedId) return Response.json({ message: "This draft has already been saved.", id: draft.savedId });
    if (draft.conflicts?.some((conflict) => !Array.isArray(body.resolvedConflicts) || !body.resolvedConflicts.includes(conflict.field))) throw new EngineError("Resolve each conflicting field in the preview before VERIFY & SAVE.", 422);
    const validated = validateEngineFields(body.fields);
    if (validated.errors.length) return Response.json({ message: "Correct validation errors before saving.", errors: validated.errors }, { status: 422 });
    const fields = validated.fields;
    // Save exactly the edited preview. Only deterministic date status is recomputed.
    const status = datedStatus(fields);
    if (status) fields.status = status;
    const collection = await getIPOsCollection();
    const slug = createIPOSlug(fields.name.replace(/\s+IPO$/i, ""));
    if (!slug) throw new EngineError("Name must produce a valid IPO slug.");
    const duplicate = await collection.findOne({ $or: [{ slug }, { name: { $regex: ipoNamePattern(fields.name), $options: "i" } }], _id: { $ne: draft.targetId ?? draft.reservedId } });
    if (duplicate) throw new EngineError("An IPO with this name already exists. Generate a new draft to review its update.", 409);
    const evidence = reviewedEvidence(fields, draft.fields, draft.evidence);
    const metadata = { dataSources: evidence, aiImport: { model: draft.model, requestId: draft.requestId, reviewedAt: new Date(), draftId: body.draftId }, updatedAt: new Date() };
    let id: ObjectId;
    if (draft.targetId) {
      id = draft.targetId;
      // Prevent an old preview from overwriting another admin's edits.
      const changes = Object.fromEntries(Object.entries(fields).filter(([key, value]) => value !== draft.original[key]));
      const sourceChanges = Object.fromEntries(Object.keys(changes).map((key) => [`dataSources.${key}`, evidence[key]]));
      const result = await collection.updateOne({ _id: id, updatedAt: draft.targetUpdatedAt ?? { $exists: false } }, { $set: { ...changes, ...sourceChanges, aiImport: metadata.aiImport, updatedAt: metadata.updatedAt } });
      if (!result.matchedCount) throw new EngineError("IPO changed since preview. Generate a fresh draft before saving.", 409);
    } else {
      id = draft.reservedId;
      await collection.updateOne({ _id: id }, { $setOnInsert: { ...fields, ...metadata, slug, oldSlugs: [], createdAt: new Date() } }, { upsert: true });
    }
    await drafts.updateOne({ _id: draft._id }, { $set: { savedId: id.toString() } });
    console.info("[ipo-engine]", { requestId: draft.requestId, ipo: fields.name, operation: "save", timestamp: new Date().toISOString(), validation: "passed", saved: true });
    return Response.json({ message: "Reviewed IPO saved.", id: id.toString() }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) return engineFailure(new EngineError("Duplicate IPO detected. Refresh the preview.", 409), "save");
    return engineFailure(error, "save");
  }
}
