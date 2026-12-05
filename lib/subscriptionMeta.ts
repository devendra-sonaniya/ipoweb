/**
 * Subscription provenance for admin full-record updates (PUT replaces the whole document).
 * - Subscription figures unchanged → keep the stored metadata (e.g. the NSE sync's time/scope).
 * - Figures changed by the admin → mark as an admin update now; a previous "NSE_ONLY" scope no
 *   longer describes the new figures, so it is dropped rather than carried over.
 * Clients can never set this metadata themselves.
 */
export const SUBSCRIPTION_FIGURES = ["subscription", "qibSubscription", "niiSubscription", "retailSubscription", "employeeSubscription", "shareholderSubscription"] as const;
export const SUBSCRIPTION_META = ["subscriptionUpdatedAt", "subscriptionScope", "subscriptionSourceUrl"] as const;

type Doc = Record<string, unknown>;
const norm = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v));

export function stripSubscriptionMeta<T extends Doc>(incoming: T): T {
  const copy: Doc = { ...incoming };
  for (const key of SUBSCRIPTION_META) delete copy[key];
  delete copy.dataSources;
  return copy as T;
}

export function subscriptionMetadataForUpdate(existing: Doc, incoming: Doc, now: Date): Doc {
  const changed = SUBSCRIPTION_FIGURES.some((f) => norm(existing[f]) !== norm(incoming[f]));
  const existingSources = existing.dataSources && typeof existing.dataSources === "object" ? (existing.dataSources as Doc) : null;
  if (!changed) {
    const kept: Doc = {};
    for (const key of SUBSCRIPTION_META) if (existing[key] !== undefined) kept[key] = existing[key];
    if (existingSources) kept.dataSources = existingSources;
    return kept;
  }
  return {
    subscriptionUpdatedAt: now,
    dataSources: { ...(existingSources ?? {}), subscription: { kind: "ADMIN", source: "IPOWEB admin update" } },
  };
}
