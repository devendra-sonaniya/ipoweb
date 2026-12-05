import "server-only";

import { connection } from "next/server";
import { getIPOsCollection } from "@/lib/ipoRepository";

export type PublicIPO = {
  name: string;
  slug: string;
  type?: string;
  status?: string;
  priceBand?: string;
  openDate?: string;
  closeDate?: string;
  allotmentDate?: string;
  listingDate?: string;
  listingPrice?: string;
  issueSize?: string;
  subscription?: string;
  subscriptionScope?: string;
  qibSubscription?: string;
  niiSubscription?: string;
  retailSubscription?: string;
  employeeSubscription?: string;
  shareholderSubscription?: string;
  updatedAt?: Date;
};

export async function getPublicIPOs(): Promise<PublicIPO[]> {
  await connection();

  try {
    const collection = await getIPOsCollection();
    return (await collection
      .find(
        { slug: { $type: "string", $ne: "" } },
        {
          projection: {
            _id: 0,
            name: 1,
            slug: 1,
            type: 1,
            status: 1,
            priceBand: 1,
            openDate: 1,
            closeDate: 1,
            allotmentDate: 1,
            listingDate: 1,
            listingPrice: 1,
            issueSize: 1,
            subscription: 1,
            subscriptionScope: 1,
            qibSubscription: 1,
            niiSubscription: 1,
            retailSubscription: 1,
            employeeSubscription: 1,
            shareholderSubscription: 1,
            updatedAt: 1,
          },
        },
      )
      .sort({ updatedAt: -1, _id: -1 })
      .toArray()) as unknown as PublicIPO[];
  } catch (error) {
    console.error("Unable to load public IPO data.", error);
    return [];
  }
}

export function hasPublicValue(value?: string) {
  const normalized = value?.trim().toUpperCase();
  return Boolean(normalized && !["--", "N/A", "NA", "TBA"].includes(normalized));
}

/**
 * IPO Subscription page data: subscription figures, dates and basic issue details only.
 * Returns null when the database is unavailable so the page can show an error state.
 */
export async function getSubscriptionPageIPOs(): Promise<import("@/lib/subscriptionView").SubscriptionSource[] | null> {
  await connection();
  try {
    const collection = await getIPOsCollection();
    const fields = [
      "name", "slug", "type", "status", "priceBand", "openDate", "closeDate", "listingDate", "lotSize", "minimumInvestment",
      "subscription", "qibSubscription", "niiSubscription", "retailSubscription", "employeeSubscription", "shareholderSubscription",
      "subscriptionScope", "subscriptionSource", "subscriptionUpdatedAt", "lastUpdated",
    ];
    return (await collection
      .find({ slug: { $type: "string", $ne: "" } }, { projection: { _id: 0, ...Object.fromEntries(fields.map((f) => [f, 1])) } })
      .sort({ updatedAt: -1, _id: -1 })
      .toArray()) as unknown as import("@/lib/subscriptionView").SubscriptionSource[];
  } catch (error) {
    console.error("Unable to load IPO subscription data.", error instanceof Error ? error.name : "Unknown error");
    return null;
  }
}

/**
 * Mainboard / SME IPO page data, filtered in MongoDB by type with only the fields the page shows.
 * SME covers "SME", "NSE SME" and "BSE SME". Returns null when the database is unavailable.
 */
export async function getMainboardPageIPOs(category: "MAINBOARD" | "SME" | "ALL" = "MAINBOARD"): Promise<import("@/lib/mainboardView").MainboardSource[] | null> {
  await connection();
  try {
    const collection = await getIPOsCollection();
    const fields = ["name", "slug", "type", "status", "priceBand", "gmp", "gmpHistory", "lotSize", "minimumInvestment", "issueSize", "openDate", "closeDate", "listingDate", "listingPrice", "subscription", "subscriptionScope"];
    return (await collection
      .find({ slug: { $type: "string", $ne: "" }, ...(category === "ALL" ? {} : { type: { $regex: category === "SME" ? /\bsme\b/i : /^\s*mainboard\s*$/i } }) }, { projection: { _id: 0, ...Object.fromEntries(fields.map((f) => [f, 1])) } })
      .sort({ updatedAt: -1, _id: -1 })
      .toArray()) as unknown as import("@/lib/mainboardView").MainboardSource[];
  } catch (error) {
    console.error(`Unable to load ${category} IPO data.`, error instanceof Error ? error.name : "Unknown error");
    return null;
  }
}
