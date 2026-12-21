import "server-only";

import { cache } from "react";
import { getIPOsCollection } from "@/lib/ipoRepository";
import { homepageIPOProjection, toHomepageIPO } from "@/lib/homepageIPOView";
import { selectTodaysListings, type ListingCandidate } from "@/lib/todaysListings";

/** Read-only: IPOs listing today (Asia/Kolkata). Never modifies records. */
export const getTodaysListings = cache(async (today: string) => {
  const collection = await getIPOsCollection();
  const records = await collection.find(
    { listingDate: { $type: "string", $ne: "" }, slug: { $type: "string", $ne: "" } },
    { projection: { _id: 0, name: 1, slug: 1, type: 1, priceBand: 1, listingDate: 1, listingExchange: 1, listingPrice: 1, nseSymbol: 1, isin: 1, updatedAt: 1 } },
  ).toArray();
  return selectTodaysListings(records as unknown as ListingCandidate[], today);
});

// Deduplicate within one server render only. GMP/subscription are never cached
// across requests, so an admin update is visible on the next page request.
export const getHomepageIPOs = cache(async () => {
  const collection = await getIPOsCollection();
  const records = await collection.find({}, { projection: homepageIPOProjection })
    .sort({ _id: -1 }).toArray();
  return records.map(toHomepageIPO);
});

/** Read-only: IPOs closing today (IST) with GMP and subscription fields (no other fields). */
export const getClosingTodayIPOs = cache(async () => {
  const { selectClosingToday } = await import("@/lib/closingToday");
  const collection = await getIPOsCollection();
  const records = await collection.find(
    { closeDate: { $type: "string", $ne: "" }, slug: { $type: "string", $ne: "" } },
    { projection: {
      _id: 0, name: 1, slug: 1, type: 1, status: 1, priceBand: 1, issueSize: 1, gmp: 1, gmpHistory: 1, openDate: 1, closeDate: 1, listingDate: 1,
      subscription: 1, qibSubscription: 1, niiSubscription: 1, retailSubscription: 1,
      subscriptionUpdatedAt: 1, subscriptionSource: 1, subscriptionScope: 1, "dataSources.subscription.kind": 1, "dataSources.subscription.source": 1,
    } },
  ).toArray();
  return selectClosingToday(records as unknown as import("@/lib/closingToday").ClosingSource[]);
});
