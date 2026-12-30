/** Pure helpers for Related IPOs (no database access; safe to import anywhere). */
import type { ObjectId } from "mongodb";

export type RelatedIpo = { id: string; name: string; slug: string; type: string };
type IpoRecord = { _id: ObjectId | string; name?: unknown; slug?: unknown; type?: unknown };

export const VALID_IPO_ID = /^[a-f0-9]{24}$/;

/**
 * IPO records in the order the admin selected them. Ids with no record (e.g. a deleted IPO), records
 * without a public slug and duplicates are dropped, so a stale id never produces a broken link.
 */
export function orderRelatedIpos(ids: readonly string[], records: readonly IpoRecord[]): RelatedIpo[] {
  const byId = new Map(records.map((r) => [String(r._id), r]));
  const seen = new Set<string>();
  const out: RelatedIpo[] = [];
  for (const id of ids) {
    const r = byId.get(id);
    if (!r || seen.has(id) || typeof r.slug !== "string" || !r.slug.trim() || typeof r.name !== "string" || !r.name.trim()) continue;
    seen.add(id);
    out.push({ id, name: r.name.trim(), slug: r.slug.trim(), type: typeof r.type === "string" ? r.type.trim() : "" });
  }
  return out;
}
