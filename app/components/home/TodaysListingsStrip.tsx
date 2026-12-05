import Link from "next/link";
import { formatMarketNumber } from "@/lib/marketFormat";
import type { TodaysListing } from "@/lib/todaysListings";

const inr = (n: number | null) => (n === null ? "--" : `₹${formatMarketNumber(n)}`);

/** Gain (green) / Loss (red) in ₹ per share and %, from the recorded issue and listing prices only. */
function GainLoss({ amount, percent }: { amount: number; percent: number }) {
  const label = amount > 0 ? "Gain" : amount < 0 ? "Loss" : "No change";
  const tone = amount > 0 ? "text-green-600" : amount < 0 ? "text-red-600" : "text-slate-400";
  const sign = amount > 0 ? "+" : amount < 0 ? "−" : "";
  return (
    <span className={`font-bold tabular-nums ${tone}`} title="Listing gain/loss = listing price − issue price">
      {label} {sign}₹{formatMarketNumber(Math.abs(amount))} ({sign}{formatMarketNumber(Math.abs(percent))}%)
    </span>
  );
}

function ListingItem({ ipo }: { ipo: TodaysListing }) {
  return (
    <li className="flex shrink-0 items-center gap-3 whitespace-nowrap border-r border-green-700/20 px-4 py-2 text-sm last:border-r-0">
      <Link href={`/ipo/${ipo.slug}`} className="font-black text-slate-100 hover:text-green-600 hover:underline">{ipo.name}</Link>
      <span className="text-slate-400">Issue Price <strong className="tabular-nums text-slate-200">{inr(ipo.issuePrice)}</strong></span>
      {ipo.listingPrice === null ? (
        <span className="rounded bg-yellow-500/15 px-1.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-yellow-600">Listing Price Pending</span>
      ) : (
        <>
          <span className="text-slate-400">Listing Price <strong className="tabular-nums text-slate-200">{inr(ipo.listingPrice)}</strong></span>
          {ipo.listingGainAmount !== null && ipo.listingGain !== null ? <GainLoss amount={ipo.listingGainAmount} percent={ipo.listingGain} /> : <span className="text-slate-400">--</span>}
        </>
      )}
    </li>
  );
}

/**
 * IPOs listing today (IST): issue price, actual listing price and listing gain/loss (₹ and %).
 * Values come from the IPO record only — never GMP or a market price. Static list (no auto-scroll);
 * it scrolls horizontally only when the user scrolls it.
 */
export async function TodaysListingsStrip({ listings }: { listings: TodaysListing[] }) {
  return (
    <section aria-labelledby="todays-listings" className="border-b border-green-700/20 bg-green-950">
      <div className="mx-auto flex max-w-[1500px] items-stretch">
        <h2 id="todays-listings" className="flex shrink-0 items-center bg-green-600 px-3 text-[11px] font-black uppercase leading-tight tracking-wide text-[#fff] sm:px-4 sm:text-xs">
          Today&apos;s IPO<br className="sm:hidden" /> Listings
        </h2>
        {listings.length === 0 ? (
          <p className="flex items-center px-4 py-2.5 text-sm text-slate-400">No IPO listed today</p>
        ) : (
          <div className="min-w-0 flex-1 overflow-x-auto" aria-label="Today's IPO listings">
            <ul className="flex w-max">{listings.map((ipo) => <ListingItem key={ipo.slug} ipo={ipo} />)}</ul>
          </div>
        )}
      </div>
    </section>
  );
}
