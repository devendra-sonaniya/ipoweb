import { NextResponse } from "next/server";
import { getTodaysListings } from "@/lib/homepageIPORepository";
import { getTodaysListingQuotes } from "@/lib/todaysListingQuotes";
import { istCalendarDate } from "@/lib/todaysListings";

/** Live / last traded prices (Groww) for IPOs listing today (IST). Never includes credentials. */
export async function GET() {
  try {
    const listings = await getTodaysListings(istCalendarDate());
    const quotes = await getTodaysListingQuotes(listings);
    return NextResponse.json({ date: istCalendarDate(), updatedAt: new Date().toISOString(), quotes }, { headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=15" } });
  } catch {
    return NextResponse.json({ message: "Listing prices are temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
