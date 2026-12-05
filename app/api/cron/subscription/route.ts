import { connectToDatabase } from "@/lib/mongodb";
import { authorizeEngine, engineFailure } from "@/lib/ipoEngineSecurity";
import { getIPOsCollection } from "@/lib/ipoRepository";
import { fetchNSESubscriptions, matchNSESubscription, NSE_SUBSCRIPTION_URL, subscriptionEligible, subscriptionPatch, subscriptionWindow } from "@/lib/ipoSubscriptions";

export const runtime = "nodejs";
export const maxDuration = 60;
export async function GET(request: Request) {
  try {
    authorizeEngine(request, "CRON_SECRET");
    const now = new Date();
    if (!subscriptionWindow(now)) return Response.json({ skipped: "Outside 09:30–17:30 IST weekday window." });
    if (process.env.IPO_SUBSCRIPTION_ENABLED !== "true") return Response.json({ skipped: "Subscription automation is disabled." });
    const collection = await getIPOsCollection();
    const candidates = (await collection.find({ status: "OPEN" }).toArray()).filter((ipo) => subscriptionEligible(ipo, now));
    if (!candidates.length) return Response.json({ skipped: "No eligible OPEN IPOs." });
    const db = await connectToDatabase();
    const runs = db.collection<{ _id: string; expiresAt: Date }>("ipo_subscription_runs");
    await runs.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    const slot = `nse:${Math.floor(now.getTime() / 3_600_000)}`;
    try { await runs.insertOne({ _id: slot, expiresAt: new Date(now.getTime() + 86400_000) }); }
    catch (error) { if ((error as { code?: number }).code === 11000) return Response.json({ skipped: "This hourly run has already started." }); throw error; }
    const rows = await fetchNSESubscriptions();
    let updated = 0, skipped = 0;
    for (const ipo of candidates) {
      const row = matchNSESubscription(rows, ipo);
      if (!row) { skipped++; continue; }
      const patch = subscriptionPatch(row, now);
      // Conditional atomic patch: never overwrite a newer admin edit or other IPO fields.
      const result = await collection.updateOne({ _id: ipo._id, status: "OPEN", openDate: ipo.openDate, closeDate: ipo.closeDate, updatedAt: ipo.updatedAt ?? { $exists: false } }, { $set: { ...patch.fields, ...patch.metadata, "dataSources.subscription": { kind: "FACT", source: NSE_SUBSCRIPTION_URL, quote: JSON.stringify(row) } } });
      updated += result.modifiedCount;
    }
    console.info("[ipo-engine]", { operation: "subscription", timestamp: now.toISOString(), source: "NSE", updated, skipped });
    return Response.json({ updated, skipped, scope: "NSE_ONLY" }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return engineFailure(error, "subscription"); }
}
