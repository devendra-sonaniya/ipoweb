import Link from "next/link";
import { DashboardFooter, DashboardHeader } from "@/app/components/DashboardChrome";
import CategoryIPOExplorer from "@/app/components/ipo/CategoryIPOExplorer";
import { buildMainboardRows, type MainboardFilters } from "@/lib/mainboardView";
import { getMainboardPageIPOs } from "@/lib/publicIPOs";
import { ComingSoonIPOs, DRHPFiledIPOs } from "./PipelineSections";
import { LatestWebStories } from "@/app/components/WebStoryCard";
import { webStoriesForIpoSlugs } from "@/lib/webStories";
import { getPublishedStories } from "@/lib/webStoryStore/publicStories";

function initialFilters(q: { type?: string; q?: string }): MainboardFilters {
  return {
    status: "ALL",
    type: q.type === "MAINBOARD" || q.type === "SME" ? q.type : "ALL",
    year: "ALL",
    query: (q.q ?? "").slice(0, 100),
  };
}

const FEATURES = [
  ["📋", "Upcoming IPOs", "Mainboard and SME issues that have not opened yet, with price band, lot size and dates from IPOWEB's IPO records."],
  ["📅", "IPO Dates", "Open, close and listing dates as recorded; the status is derived from these dates."],
  ["📈", "After Opening", "Subscription and listing performance appear on the Mainboard, SME and IPO pages once bidding starts."],
  ["📄", "Source Documents", "Each IPO page links its DRHP / RHP where the document link is available."],
] as const;

export default async function UpcomingIPOPage({ searchParams }: { searchParams: Promise<{ type?: string; q?: string }> }) {
  const query = await searchParams;
  const todayISO = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const ipos = await getMainboardPageIPOs("ALL");
  // Upcoming (status derived from dates), Mainboard and SME, only with officially announced open and close dates.
  const rows = ipos ? buildMainboardRows(ipos, new Date(`${todayISO}T00:00:00`), () => true).filter((r) => r.status === "UPCOMING" && r.openISO && r.closeISO) : [];
  const headerIPOs = (ipos ?? []).map(({ name, slug, type }) => ({ name, slug, type }));
  // Stories of the upcoming IPOs listed on this page only.
  const stories = rows.length ? webStoriesForIpoSlugs(rows.map((r) => r.slug), await getPublishedStories()) : [];

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <DashboardHeader ipos={headerIPOs} />
      <section className="ipoweb-navy bg-[#0b1736]">
        <div className="mx-auto max-w-[1500px] px-5 pb-6 pt-8 max-md:px-3">
          <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
            <Link href="/" className="hover:text-green-400">Home</Link> <span aria-hidden="true">›</span> Upcoming IPOs
          </nav>
          <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">Upcoming <span className="text-green-400">IPOs</span></h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300 sm:text-base">Track upcoming Mainboard and SME IPOs with price bands, lot sizes, issue sizes and open, close and listing dates.</p>
        </div>
      </section>

      {ipos === null ? (
        <div className="mx-auto max-w-[1500px] px-5 py-10 max-md:px-3">
          <p role="alert" className="rounded-xl border border-red-500/40 bg-slate-900 p-8 text-center font-bold text-red-300">Upcoming IPO data is temporarily unavailable. Please try again shortly.</p>
        </div>
      ) : (
        <CategoryIPOExplorer rows={rows} initial={initialFilters(query)} label="Upcoming" archiveHref="/ipo-listing" showMinimumInvestment upcoming
          beforeTable={<DRHPFiledIPOs />} sidebar={<ComingSoonIPOs />} />
      )}

      {stories.length ? <div className="mx-auto max-w-[1500px] px-5 pb-6 max-md:px-3"><LatestWebStories stories={stories} title="Upcoming IPO Web Stories" /></div> : null}

      <section aria-label="About this page" className="mx-auto max-w-[1500px] px-5 pb-8 max-md:px-3">
        <ul className="grid gap-3 rounded-xl border border-slate-700/60 bg-slate-900 p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(([icon, title, text]) => (
            <li key={title} className="flex gap-3">
              <span aria-hidden="true" className="text-xl">{icon}</span>
              <span><span className="block text-sm font-black">{title}</span><span className="text-xs leading-5 text-slate-400">{text}</span></span>
            </li>
          ))}
        </ul>
      </section>

      <nav aria-label="Related IPO pages" className="mx-auto flex max-w-[1500px] flex-wrap gap-3 px-5 pb-10 max-md:px-3">
        {[["Mainboard IPOs", "/mainboard-ipo"], ["SME IPOs", "/sme-ipo"], ["IPO Subscription", "/ipo-subscription"], ["Listed IPOs", "/ipo-listing"], ["IPO GMP", "/ipo-gmp"]].map(([label, href]) => (
          <Link key={href} href={href} className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-bold hover:border-green-400 hover:text-green-400">{label}</Link>
        ))}
      </nav>
      <DashboardFooter />
    </main>
  );
}
