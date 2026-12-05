import Link from "next/link";
import { GrowwAdBanner } from "@/app/components/GrowwAdBanner";
import type { ClosingRow } from "@/lib/closingToday";
import { ClosingTodayIPOs } from "./ClosingTodayIPOs";
import { IPOWEBPromo } from "./IPOWEBPromo";
import type { HomepageIPO } from "@/lib/homepageIPOView";

export type GMPItem = Pick<HomepageIPO, "name" | "slug" | "gmp" | "listingGain" | "type">;

const QUICK_LINKS = [
  { href: "/upcoming-ipo", label: "Upcoming IPOs", icon: "📅" },
  { href: "/ipo-gmp", label: "IPO GMP", icon: "📈" },
  { href: "/ipo-listing", label: "Listed IPOs", icon: "🏁" },
  { href: "/market-news/category/ipo-news", label: "IPO News", icon: "📰" },
] as const;

const gainTone = (value: string) => value.trim().startsWith("-") ? "text-red-400" : "text-green-400";

/** Right sidebar beside the IPO table: Groww ad → IPO GMP → Quick Links → IPOWEB promo (stacks below the table under xl). */
export function IPOSidebar({ gmp, closingToday = [] }: { gmp: GMPItem[]; closingToday?: ClosingRow[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
      <div className="min-w-0 sm:col-span-2 xl:col-span-1"><GrowwAdBanner compact /></div>
      {closingToday.length ? <div className="min-w-0 sm:col-span-2 xl:col-span-1"><ClosingTodayIPOs rows={closingToday} /></div> : null}
      <section aria-labelledby="sidebar-gmp" className="min-w-0 rounded-xl border border-slate-700/60 bg-slate-900 p-3.5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 id="sidebar-gmp" className="text-sm font-black uppercase tracking-wide text-white">IPO GMP</h2>
          <Link href="/ipo-gmp" className="text-xs font-bold text-green-500 hover:underline">View all →</Link>
        </div>
        {gmp.length ? (
          <ul className="mt-2 divide-y divide-slate-800">
            {gmp.map((ipo) => (
              <li key={ipo.slug}>
                <Link href={`/ipo/${ipo.slug}`} className="flex items-center justify-between gap-3 py-1.5 text-sm hover:text-green-400">
                  <span className="min-w-0 truncate font-semibold text-slate-200">{ipo.name}</span>
                  <span className="shrink-0 text-right tabular-nums">
                    <span className={`font-black ${gainTone(ipo.gmp)}`}>₹{ipo.gmp.replace(/^₹\s*/, "")}</span>
                    {ipo.listingGain ? <span className={`ml-1.5 text-xs ${gainTone(ipo.listingGain)}`}>({ipo.listingGain})</span> : null}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm text-slate-400">No GMP data available right now.</p>}
        <p className="mt-2 text-[11px] leading-4 text-slate-500">GMP is unofficial grey-market data, not from SEBI, NSE or BSE.</p>
      </section>

      <nav aria-labelledby="sidebar-quick-links" className="min-w-0 rounded-xl border border-slate-700/60 bg-slate-900 p-3.5 shadow-sm">
        <h2 id="sidebar-quick-links" className="text-sm font-black uppercase tracking-wide text-white">Quick Links</h2>
        <ul className="mt-2 grid grid-cols-2 gap-2">
          {QUICK_LINKS.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className="flex min-w-0 items-center gap-1.5 rounded-lg border border-slate-800 px-2.5 py-2 text-[13px] font-bold text-slate-200 transition hover:border-green-500 hover:text-green-400">
                <span aria-hidden="true">{link.icon}</span>{link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="min-w-0 sm:col-span-2 xl:col-span-1"><IPOWEBPromo /></div>
    </div>
  );
}
