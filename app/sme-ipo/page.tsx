import Link from "next/link";
import { DashboardFooter, DashboardHeader } from "@/app/components/DashboardChrome";
import CategoryIPOExplorer from "@/app/components/ipo/CategoryIPOExplorer";
import { buildMainboardRows, isSME, type MainboardFilters, type MainboardStatusFilter } from "@/lib/mainboardView";
import { getMainboardPageIPOs } from "@/lib/publicIPOs";

const STATUSES: MainboardStatusFilter[] = ["OPEN", "CLOSE_TODAY", "UPCOMING", "LISTED", "CLOSED"];

function initialFilters(q: { status?: string; year?: string; q?: string }): MainboardFilters {
  return {
    status: STATUSES.includes(q.status as MainboardStatusFilter) ? (q.status as MainboardStatusFilter) : "ALL",
    year: /^\d{4}$/.test(q.year ?? "") ? Number(q.year) : "ALL",
    query: (q.q ?? "").slice(0, 100),
  };
}

const FEATURES = [
  ["📋", "SME IPOs", "NSE Emerge and BSE SME issues with price band, lot size, minimum investment and dates from IPOWEB's IPO records."],
  ["📊", "Subscription", "Overall subscription as recorded; figures marked “NSE only” are synced from NSE and may be delayed."],
  ["📈", "Listing Performance", "Listing gain is calculated only from the recorded issue price and actual listing price."],
  ["📄", "Source Documents", "Each IPO page links its DRHP / RHP where the document link is available."],
] as const;

export default async function SMEIPOPage({ searchParams }: { searchParams: Promise<{ status?: string; year?: string; q?: string }> }) {
  const query = await searchParams;
  const todayISO = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const ipos = await getMainboardPageIPOs("SME");
  const rows = ipos ? buildMainboardRows(ipos, new Date(`${todayISO}T00:00:00`), isSME) : [];
  const headerIPOs = (ipos ?? []).map(({ name, slug, type }) => ({ name, slug, type }));

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <DashboardHeader ipos={headerIPOs} />
      <section className="ipoweb-navy bg-[#0b1736]">
        <div className="mx-auto max-w-[1500px] px-5 pb-6 pt-8 max-md:px-3">
          <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
            <Link href="/" className="hover:text-green-400">Home</Link> <span aria-hidden="true">›</span> SME IPOs
          </nav>
          <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">SME <span className="text-green-400">IPOs</span></h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300 sm:text-base">Track SME IPOs across Open, Upcoming, Listed and Closed categories.</p>
          <p className="mt-2 max-w-3xl text-xs leading-5 text-slate-400">SME IPOs usually have larger lot sizes and a higher minimum investment than Mainboard IPOs — check both before applying.</p>
        </div>
      </section>

      {ipos === null ? (
        <div className="mx-auto max-w-[1500px] px-5 py-10 max-md:px-3">
          <p role="alert" className="rounded-xl border border-red-500/40 bg-slate-900 p-8 text-center font-bold text-red-300">SME IPO data is temporarily unavailable. Please try again shortly.</p>
        </div>
      ) : rows.length === 0 ? (
        <div className="mx-auto max-w-[1500px] px-5 py-10 max-md:px-3">
          <p className="rounded-xl border border-slate-700/60 bg-slate-900 p-8 text-center text-slate-400">No SME IPOs available right now.</p>
        </div>
      ) : (
        <CategoryIPOExplorer rows={rows} initial={initialFilters(query)} label="SME" archiveHref="/ipo-listing?type=SME" showMinimumInvestment />
      )}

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
        {[["SME IPO GMP", "/ipo-gmp"], ["SME IPO Subscription", "/ipo-subscription?type=SME"], ["SME IPO Allotment", "/ipo-allotment-status"], ["Mainboard IPOs", "/mainboard-ipo"]].map(([label, href]) => (
          <Link key={href} href={href} className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-bold hover:border-green-400 hover:text-green-400">{label}</Link>
        ))}
      </nav>
      <DashboardFooter />
    </main>
  );
}
