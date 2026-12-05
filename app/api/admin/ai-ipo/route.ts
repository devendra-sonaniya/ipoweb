import { requireAdmin } from "@/lib/adminAuth";
import { ObjectId } from "mongodb";
import { generateIPODraft, sourceDomains, allowedSourceURL, type EngineSource, type EngineResult } from "@/lib/ipoEngine";
import { engineDrafts } from "@/lib/ipoEngineDrafts";
import { boundedJSON, EngineError, engineFailure, engineRateLimit } from "@/lib/ipoEngineSecurity";
import { ENGINE_FIELDS, ipoNamePattern, reviewedEvidence, validateEngineFields, type EngineFields } from "@/lib/ipoEngineValidation";
import { createIPOSlug, type IPORecord } from "@/lib/ipoRepository";
import { connectToDatabase } from "@/lib/mongodb";
import { fetchNSESubscriptions, matchNSESubscription, subscriptionPatch } from "@/lib/ipoSubscriptions";
import { chatSourceLink, chatTask, linksInMessage, mergeChatFields, requestedFieldChanges, SOURCE_UNAVAILABLE, type ChatSourceLink } from "@/lib/ipoChat";
import { readApprovedSource } from "@/lib/ipoEngineSources";
import { extractIPOFields } from "@/lib/ipoTextExtractor";
import { GMP_FIELDS } from "@/lib/ipoEngineValidation";

export const runtime = "nodejs";
export const maxDuration = 300;
const json = (body: unknown) => Response.json(body, { headers: { "Cache-Control": "no-store" } });
const fieldNames = new Set<string>(ENGINE_FIELDS);

export async function POST(request: Request) {
  try {
    await requireAdmin(request);
    const body = await boundedJSON(request, 900_000);
    const message = typeof body.instruction === "string" ? body.instruction.trim() : "";
    if (!message || message.length > 250_000) throw new EngineError("Enter a message of 1–250,000 characters.");
    if (body.documents !== undefined) throw new EngineError("PDF upload is no longer supported. Add an NSE/BSE/DRHP/RHP source link instead.");
    const drafts = await engineDrafts();
    const previous = typeof body.draftId === "string" && /^[a-f0-9]{24}$/.test(body.draftId)
      ? await drafts.findOne({ _id: new ObjectId(body.draftId), expiresAt: { $gt: new Date() } }) : null;
    if (body.draftId && !previous) throw new EngineError("Draft expired. Start a new conversation and provide the IPO data again.", 404);
    if (body.currentFields !== undefined && (!body.currentFields || typeof body.currentFields !== "object" || Array.isArray(body.currentFields) || Object.entries(body.currentFields).some(([key, value]) => !fieldNames.has(key) || typeof value !== "string" || value.length > 20_000))) throw new EngineError("Invalid editable IPO fields.");
    const current: EngineFields = { ...previous?.fields, ...(body.currentFields as EngineFields | undefined) };
    const resolved = Array.isArray(body.resolvedConflicts) ? body.resolvedConflicts.filter((key): key is string => typeof key === "string" && fieldNames.has(key)) : [];
    const task = chatTask(message, Boolean(previous?.sourceContext?.length));
    let scope = typeof body.scope === "string" ? body.scope : task.scope;
    if (!["DEFAULT", "NSE", "BSE", "DOCUMENTS"].includes(scope)) throw new EngineError("Invalid source scope.");
    if (task.scope !== "DEFAULT") scope = task.scope;
    const missing = ENGINE_FIELDS.filter((key) => !current[key]);
    if (task.preview || task.save || task.missing) {
      return json({ ...(previous ? { draftId: previous._id.toString(), fields: current, evidence: reviewedEvidence(current, previous.fields, previous.evidence), sources: previous.sources, sourceLinks: previous.sourceLinks || [], conflicts: previous.conflicts || [], warnings: previous.warnings, model: previous.model, existingName: previous.targetId ? current.name : null, missing } : {}), message: task.save ? "Review the IPO preview, resolve any conflicts and click VERIFY & SAVE. Chat cannot publish an IPO." : !previous ? "Provide the IPO name, source link or IPO data first so I can prepare a preview." : task.missing ? `Missing fields: ${missing.join(", ") || "none"}. Existing values still require admin verification.` : "Your editable IPO preview is ready. Review the values and source evidence below." });
    }
    await engineRateLimit();
    let suppliedLinks: ChatSourceLink[];
    try {
      if (body.sourceLinks !== undefined && (!Array.isArray(body.sourceLinks) || body.sourceLinks.length > 8)) throw new Error("Add at most eight source links per conversation.");
      suppliedLinks = (Array.isArray(body.sourceLinks) ? body.sourceLinks : []).map((link) => {
        if (!link || typeof link.url !== "string" || !["NSE", "BSE", "DRHP", "RHP", "OTHER"].includes(link.kind)) throw new Error("Invalid source link.");
        return chatSourceLink(link.url, link.kind);
      });
      suppliedLinks.push(...linksInMessage(message));
    } catch (error) { throw new EngineError(error instanceof Error ? error.message : "Invalid source link."); }
    const links = [...new Map([...(previous?.sourceLinks || []), ...suppliedLinks].map((link) => [link.url, link])).values()];
    if (links.length > 8) throw new EngineError("Add at most eight source links per conversation. Start a new chat for another IPO.");
    const raw = typeof body.raw === "string" && body.raw.trim() ? body.raw.trim() : task.raw ? message : "";
    if (raw.length > 250_000) throw new EngineError("Source text is too large.", 413);
    const narrow = scope === "NSE" || scope === "BSE";
    const domains = sourceDomains(scope, "");
    const warnings: string[] = [];
    const activeLinks = links.filter((link) => !narrow || allowedSourceURL(link.url, domains));
    if (activeLinks.length < links.length) warnings.push(`Only ${scope} links are used for this request; other conversation links are retained for later.`);
    let sources: EngineSource[] = (previous?.sourceContext || []).filter((source) => !narrow || Boolean(source.url && allowedSourceURL(source.url, domains)));
    if (raw && !task.research) sources = [];
    if (raw) sources.push({ id: `raw-${crypto.randomUUID()}`, label: "Admin-provided IPO data (not independently verified)", text: raw });
    // Explicit links authorize those exact URLs; external search remains exchange-only.
    if (!raw || task.research) {
      const fetched = await Promise.allSettled(activeLinks.filter((link) => !sources.some((source) => source.url === link.url)).map(async (link) => ({ id: `link-${crypto.randomUUID()}`, label: `${link.kind === "OTHER" ? "Explicitly approved" : link.kind} source`, url: link.url, text: await readApprovedSource(link.url, [new URL(link.url).hostname]) })));
      for (const result of fetched) {
        if (result.status === "fulfilled" && result.value.text.trim()) sources.push(result.value);
        else warnings.push(SOURCE_UNAVAILABLE);
      }
    }
    if (sources.reduce((sum, source) => sum + source.text.length, 0) > 500_000) throw new EngineError("Conversation sources exceed 500,000 characters. Start a new chat with fewer sources.", 413);
    if (activeLinks.length && !sources.length && !task.research) throw new EngineError(SOURCE_UNAVAILABLE, 422);
    const context = `\nCurrent IPO form (unverified context, not evidence): ${JSON.stringify(current)}`;
    const instruction = raw ? `Parse the admin-provided IPO data into the existing schema. Preserve supplied values, leave missing values blank. Admin message: ${message.slice(-4000)}${context}` : `${message}${context}`;
    let result: EngineResult;
    if (/^update subscription\b/i.test(message)) {
      const name = message.replace(/^update subscription\s*(?:for\s+)?/i, "").trim();
      if (!name) throw new EngineError("Use: Update subscription for [exact IPO name].");
      if (scope === "BSE" || scope === "DOCUMENTS") throw new EngineError("The connected subscription provider is NSE. No BSE subscription provider is connected.", 422);
      const match = matchNSESubscription(await fetchNSESubscriptions(), { name });
      if (!match) throw new EngineError("No exact, unambiguous NSE issue match. Subscription left unchanged.", 422);
      const fields = { name, ...subscriptionPatch(match).fields };
      result = { fields, evidence: Object.fromEntries(Object.keys(fields).map((key) => [key, { kind: "FACT" as const, source: "https://www.nseindia.com/api/ipo-current-issue", quote: JSON.stringify(match) }])), message: "NSE-only total bid multiple. Review before saving; category and consolidated exchange figures are unavailable.", warnings: [], missing: ENGINE_FIELDS.filter((key) => !(key in fields)), model: "NSE direct (no AI)", requestId: crypto.randomUUID(), sources: [{ id: "nse", label: "NSE current issues", url: "https://www.nseindia.com/api/ipo-current-issue" }] };
    } else {
      result = await generateIPODraft({ instruction, sources, scope, extraDomains: "", research: task.research && scope !== "DOCUMENTS" && (activeLinks.length === 0 || sources.length === 0), history: typeof body.history === "string" ? body.history.slice(-12000) : "" });
    }
    // Preserve valid, explicitly labelled supplied values independently of model wording.
    if (raw) for (const item of extractIPOFields([{ text: raw }], "TEXT").fields) {
      if (item.state !== "POPULATED" || typeof item.value !== "string" || GMP_FIELDS.has(item.field)) continue;
      if (validateEngineFields({ [item.field]: item.value }, false).errors.length) continue;
      if (result.fields[item.field] && result.fields[item.field] !== item.value) warnings.push(`${item.field}: kept the admin-provided value instead of Astra's proposed value (${result.fields[item.field]}).`);
      result.fields[item.field] = item.value;
      result.evidence[item.field] = {
        kind: "FACT",
        source: "Admin-provided IPO data (not independently verified)",
        quote: item.source.snippet ?? "",
      };
    }
    if (previous?.fields.name && result.fields.name && !new RegExp(ipoNamePattern(previous.fields.name), "i").test(result.fields.name) && !requestedFieldChanges(message).has("name")) throw new EngineError("This response refers to a different IPO. Start a new chat to keep IPO drafts separate.", 409);
    // Follow-ups target the same draft. New IPOs start with New chat.
    const collection = (await connectToDatabase()).collection<IPORecord>("ipos");
    const name = result.fields.name;
    const existing = previous?.savedId ? await collection.findOne({ _id: new ObjectId(previous.savedId) }) : !previous?.fields.name && name ? await collection.findOne({ $or: [{ slug: createIPOSlug(name.replace(/\s+IPO$/i, "")) }, { name: { $regex: ipoNamePattern(name), $options: "i" } }] }) : null;
    if (previous?.savedId && !existing) throw new EngineError("The saved IPO is no longer available. Start a new chat.", 409);
    const original: EngineFields = previous?.fields.name && !previous.savedId ? previous.original : (existing ? Object.fromEntries(ENGINE_FIELDS.filter((key) => typeof existing[key] === "string").map((key) => [key, existing[key] as string])) : {});
    const base = { ...original, ...current };
    const manualKeys = Object.keys(current).filter((key) => current[key] !== (previous?.fields[key] || ""));
    const protectedFields = [...new Set([...(previous?.protectedFields || []), ...manualKeys])];
    const merged = mergeChatFields(base, result.fields, result.evidence, message, protectedFields);
    const evidence = reviewedEvidence(base, previous?.fields || original, previous?.evidence || (existing?.dataSources as typeof result.evidence) || {});
    for (const key of merged.accepted) if (result.evidence[key]) evidence[key] = result.evidence[key];
    if (raw) protectedFields.push(...merged.accepted);
    const conflicts = [...(previous?.conflicts || []).filter((conflict) => !resolved.includes(conflict.field) && !merged.accepted.includes(conflict.field) && !manualKeys.includes(conflict.field) && !merged.conflicts.some((next) => next.field === conflict.field)), ...merged.conflicts];
    const sourceContext = [...new Map([...(previous?.sourceContext || []), ...(result.sourceContext || sources)].map((source) => [source.id, source])).values()];
    if (sourceContext.reduce((sum, source) => sum + source.text.length, 0) > 500_000) throw new EngineError("Conversation sources exceed the limit. Start a new chat with fewer sources.", 413);
    const draft = { ...result, _id: new ObjectId(), fields: merged.fields, evidence, conflicts, protectedFields: [...new Set(protectedFields)], sourceLinks: links, sourceContext, sources: sourceContext.map(({ id, label, url }) => ({ id, label, url })), missing: ENGINE_FIELDS.filter((key) => !merged.fields[key]), warnings: [...new Set([...warnings, ...result.warnings])], original, targetId: existing?._id ?? previous?.targetId ?? null, targetUpdatedAt: existing?.updatedAt ?? previous?.targetUpdatedAt ?? null, reservedId: previous?.reservedId ?? new ObjectId(), createdAt: new Date(), expiresAt: new Date(Date.now() + 86400_000) };
    if (conflicts.length) draft.message += `\n${conflicts.length} conflicting field(s) need your decision. Your current values were kept; compare them with the proposed source values in the preview.`;
    await drafts.insertOne(draft);
    // Source text and persistence metadata stay server-side.
    return json({ draftId: draft._id.toString(), fields: draft.fields, evidence, conflicts, sourceLinks: links, sources: draft.sources, missing: draft.missing, warnings: draft.warnings, message: draft.message, model: draft.model, existingName: draft.targetId ? (original.name || draft.fields.name) : null, validation: validateEngineFields(draft.fields).errors });
  } catch (error) { return engineFailure(error, "generate"); }
}
