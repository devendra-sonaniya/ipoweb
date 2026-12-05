import Link from "next/link";
import { DashboardFooter, DashboardHeader } from "@/app/components/DashboardChrome";
import { getSubscriptionPageIPOs } from "@/lib/publicIPOs";
import { buildSubscriptionRows, type SubscriptionFilters } from "@/lib/subscriptionView";
import SubscriptionExplorer from "./SubscriptionExplorer";

function initialFilters(q: { type?: string; status?: string; q?: string }): SubscriptionFilters {
  return {
    type: q.type === "MAINBOARD" || q.type === "SME" ? q.type : "ALL",
    status: q.status === "OPEN" || q.status === "CLOSED" || q.status === "UPCOMING" ? q.status : "ALL",
    query: (q.q ?? "").slice(0, 100),
  };
}

export default async function IPOSubscriptionPage({ searchParams }: { searchParams: Promise<{ type?: string; status?: string; q?: string }> }) {
  const query = await searchParams;
  const todayISO = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const ipos = await getSubscriptionPageIPOs();
  const rows = ipos ? buildSubscriptionRows(ipos, new Date(`${todayISO}T00:00:00`)) : [];
  const headerIPOs = (ipos ?? []).map(({ name, slug, type }) => ({ name, slug, type }));

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <DashboardHeader ipos={headerIPOs} />
      <section className="ipoweb-navy bg-[#0b1736]">
        <div className="mx-auto max-w-[1500px] px-5 pb-6 pt-8 max-md:px-3">
          <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
            <Link href="/" className="hover:text-green-400">Home</Link> <span aria-hidden="true">/</span> IPO Subscription
          </nav>
          <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">IPO <span className="text-green-400">Subscription Status</span></h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300 sm:text-base">Track live IPO subscription demand across Retail, NII and QIB categories.</p>
        </div>
      </section>

      {ipos === null ? (
        <div className="mx-auto max-w-[1500px] px-5 py-10 max-md:px-3">
          <p role="alert" className="rounded-xl border border-red-500/40 bg-slate-900 p-8 text-center font-bold text-red-300">Subscription data is temporarily unavailable. Please try again shortly.</p>
        </div>
      ) : (
        <SubscriptionExplorer rows={rows} todayISO={todayISO} initial={initialFilters(query)} />
      )}

      <nav aria-label="Related IPO pages" className="mx-auto flex max-w-[1500px] flex-wrap gap-3 px-5 pb-10 max-md:px-3">
        {[["Current IPOs", "/current-ipo"], ["IPO GMP Today", "/ipo-gmp"], ["IPO Allotment Status", "/ipo-allotment-status"], ["Listed IPOs", "/ipo-listing"]].map(([label, href]) => (
          <Link key={href} href={href} className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-bold hover:border-green-400 hover:text-green-400">{label}</Link>
        ))}
      </nav>
      <DashboardFooter />
    </main>
  );
}
