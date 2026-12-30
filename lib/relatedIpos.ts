import "server-only";
import { ObjectId } from "mongodb";
import { getIPOsCollection } from "./ipoRepository";
import { orderRelatedIpos, VALID_IPO_ID, type RelatedIpo } from "./relatedIposView";

export type { RelatedIpo } from "./relatedIposView";

/** Read only: the related IPOs of an article (at most 10). Returns [] when nothing valid is selected. */
export async function getRelatedIposByIds(ids: readonly string[] | undefined): Promise<RelatedIpo[]> {
  const valid = [...new Set((ids ?? []).filter((id) => VALID_IPO_ID.test(id)))].slice(0, 10);
  if (!valid.length) return [];
  const collection = await getIPOsCollection();
  const records = await collection.find({ _id: { $in: valid.map((id) => new ObjectId(id)) } }, { projection: { _id: 1, name: 1, slug: 1, type: 1 } }).toArray();
  return orderRelatedIpos(valid, records as Parameters<typeof orderRelatedIpos>[1]);
}
