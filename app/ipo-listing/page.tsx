import Link from "next/link";
import { DashboardFooter, DashboardHeader } from "@/app/components/DashboardChrome";
import { buildListedRows, type ListedFilters } from "@/lib/listedIPOs";
import { getPublicIPOs } from "@/lib/publicIPOs";
import ListedIPOExplorer from "./ListedIPOExplorer";

/** Accepts the existing links (?type=SME&date=2025|today) and the new ones (?year=2025&q=). */
function initialFilters(query: { type?: string; date?: string; year?: string; q?: string }): ListedFilters {
  const type = query.type === "MAINBOARD" || query.type === "SME" ? query.type : "ALL";
  const rawYear = query.year ?? query.date;
  const year = rawYear === "today" ? "TODAY" : /^\d{4}$/.test(rawYear ?? "") ? Number(rawYear) : "ALL";
  return { type, year, query: (query.q ?? "").slice(0, 100) };
}

export default async function IPOListingPage({ searchParams }: {
  searchParams: Promise<{ date?: string; type?: string; year?: string; q?: string }>;
}) {
  const query = await searchParams;
  const todayISO = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

  let allIPOs: Awaited<ReturnType<typeof getPublicIPOs>> = [];
  let loadError = false;
  try {
    allIPOs = await getPublicIPOs();
  } catch {
    loadError = true;
  }
  const rows = buildListedRows(allIPOs, todayISO);
  const headerIPOs = allIPOs.map(({ name, slug, type }) => ({ name, slug, type }));

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <DashboardHeader ipos={headerIPOs} />
      <section className="ipoweb-navy bg-[#0b1736]">
        <div className="mx-auto max-w-[1500px] px-5 pb-6 pt-8 max-md:px-3">
          <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
            <Link href="/" className="hover:text-green-400">Home</Link> <span aria-hidden="true">/</span> Listed IPOs
          </nav>
          <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">Listed <span className="text-green-400">IPOs</span></h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300 sm:text-base">
            Mainboard and SME IPO listings with issue price, listing price and listing-day gain or loss, calculated from IPOWEB&apos;s IPO records.
          </p>
        </div>
      </section>

      {loadError ? (
        <div className="mx-auto max-w-[1500px] px-5 py-10 max-md:px-3">
          <p role="alert" className="rounded-xl border border-red-500/40 bg-slate-900 p-8 text-center font-bold text-red-300">Listed IPO data is temporarily unavailable. Please try again shortly.</p>
        </div>
      ) : (
        <ListedIPOExplorer rows={rows} todayISO={todayISO} initial={initialFilters(query)} />
      )}

      <nav aria-label="Related IPO pages" className="mx-auto flex max-w-[1500px] flex-wrap gap-3 px-5 pb-10 max-md:px-3">
        {[["IPO GMP Today", "/ipo-gmp"], ["Current IPOs", "/current-ipo"], ["Upcoming IPOs", "/upcoming-ipo"], ["Mainboard IPOs", "/mainboard-ipo"], ["SME IPOs", "/sme-ipo"]].map(([label, href]) => (
          <Link key={href} href={href} className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-bold hover:border-green-400 hover:text-green-400">{label}</Link>
        ))}
      </nav>
      <DashboardFooter />
    </main>
  );
}
