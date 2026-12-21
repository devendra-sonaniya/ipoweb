import { connection } from "next/server";
import HomeClient from "./HomeClient";
import { BreakingNewsSection, LatestIPONewsSection } from "./components/home/HomeNews";
import { IPOSidebar, type GMPItem } from "./components/home/IPOSidebar";
import { MarketIndicesStrip } from "./components/home/MarketIndicesStrip";
import { TodaysListingsStrip } from "./components/home/TodaysListingsStrip";
import { ClosingTodayIPOs } from "./components/home/ClosingTodayIPOs";
import { getIPOStatus } from "@/lib/allotmentButtonState";
import { getClosingTodayIPOs, getHomepageIPOs, getTodaysListings } from "@/lib/homepageIPORepository";
import { orderHomepageIPOs, type HomepageIPO } from "@/lib/homepageIPOView";
import { getHomepageBreakingNews, getLatestNewsInCategories, type NewsListItem } from "@/lib/marketNews/repository";

const IPO_NEWS_CATEGORIES = ["ipo-news", "mainboard-ipo", "sme-ipo"];

/** Settles a loader without letting one failing section break the homepage. */
async function settle<T>(label: string, load: () => Promise<T>, fallback: T): Promise<{ value: T; failed: boolean }> {
  try {
    return { value: await load(), failed: false };
  } catch {
    console.error(`Unable to load homepage ${label}.`);
    return { value: fallback, failed: true };
  }
}

/** Latest GMP for IPOs that have not listed yet (open/upcoming/closed), in homepage priority order. */
function latestGMP(ipos: HomepageIPO[], today: Date, limit = 6): GMPItem[] {
  return ipos
    .filter((ipo) => ipo.slug && ipo.gmp.trim() && !["--", "N/A", "NA"].includes(ipo.gmp.trim().toUpperCase()) && getIPOStatus(ipo, today) !== "LISTED")
    .slice(0, limit)
    .map(({ name, slug, gmp, listingGain, type }) => ({ name, slug, gmp, listingGain, type }));
}

export default async function Home() {
  await connection();
  // A shared India calendar date keeps date-dependent SSR and hydration equal,
  // including when the server and visitor are in different time zones.
  const calendarDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());

  const [ipoResult, listings, breaking] = await Promise.all([
    settle("IPO data", getHomepageIPOs, [] as HomepageIPO[]),
    settle("today's listings", () => getTodaysListings(calendarDate), []),
    settle("breaking news", () => getHomepageBreakingNews(3), [] as NewsListItem[]),
  ]);
  const closingToday = await settle("today closing IPOs", getClosingTodayIPOs, []);
  const ipoNews = await settle("IPO news", () => getLatestNewsInCategories(IPO_NEWS_CATEGORIES, 6, breaking.value.map((n) => n.slug)), [] as NewsListItem[]);

  const ipos = ipoResult.failed ? [] : orderHomepageIPOs(ipoResult.value, calendarDate);
  const loadError = ipoResult.failed ? "Unable to load IPO data." : null;
  const today = new Date(`${calendarDate}T00:00:00`);

  return (
    <HomeClient
      ipos={ipos}
      loadError={loadError}
      calendarDate={calendarDate}
      slots={{
        belowHeader: <><MarketIndicesStrip /><TodaysListingsStrip listings={listings.value} /><ClosingTodayIPOs rows={closingToday.value} /></>,
        beforeTable: <BreakingNewsSection items={breaking.value} error={breaking.failed} />,
        sidebar: <IPOSidebar gmp={latestGMP(ipos, today)} />,
        afterTable: <LatestIPONewsSection items={ipoNews.value} error={ipoNews.failed} />,
      }}
    />
  );
}
