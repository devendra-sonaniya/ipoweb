import Link from "next/link";
import { formatMarketNumber } from "@/lib/marketFormat";
import { isMainboard, isSME } from "@/lib/mainboardView";
import type { TodaysListing } from "@/lib/todaysListings";

const inr = (n: number | null) => (n === null ? "--" : `₹${formatMarketNumber(n)}`);
const toneOf = (n: number) => (n > 0 ? "text-green-500" : n < 0 ? "text-red-500" : "text-slate-400");
const signOf = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "");
/** Same IPO-name colours as the homepage IPO table: Mainboard sky, SME yellow, otherwise neutral. */
const nameTone = (type?: string | null) => (isMainboard(type ?? "") ? "text-sky-400" : isSME(type ?? "") ? "text-yellow-400" : "text-slate-100");

/** Gain (₹) and Gain (%) cells; "--" unless both the issue and the recorded listing price exist. */
function GainCells({ ipo }: { ipo: TodaysListing }) {
  const { listingGainAmount: amount, listingGain: percent } = ipo;
  if (ipo.listingPrice === null || ipo.issuePrice === null || amount === null || percent === null) {
    return <><td className="px-2 py-1 text-right text-slate-500">--</td><td className="py-1 pl-2 text-right text-slate-500">--</td></>;
  }
  return (
    <>
      <td className={`px-2 py-1 text-right font-black ${toneOf(amount)}`}>{signOf(amount)}₹{formatMarketNumber(Math.abs(amount))}</td>
      <td className={`py-1 pl-2 text-right font-black ${toneOf(amount)}`}>{signOf(amount)}{formatMarketNumber(Math.abs(percent))}%</td>
    </>
  );
}

/**
 * IPOs listing today (IST): one compact row per IPO with issue price, recorded listing price and
 * listing gain in ₹ and % (listing − issue). Values come from the IPO record only — never GMP or a
 * live market price. Width is capped so the rows stay compact on wide screens.
 */
export async function TodaysListingsStrip({ listings }: { listings: TodaysListing[] }) {
  return (
    <section aria-labelledby="todays-listings" className="bg-slate-950">
      {/* Same wrapper, width and box styling as Today Closing IPOs (and the homepage IPO table column). */}
      <div className="mx-auto max-w-[1500px] px-5 py-1.5 max-md:px-3">
        <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(280px,25%)] xl:gap-6">
        <div className="min-w-0 overflow-hidden rounded-lg border border-slate-700 bg-slate-900">
          <div className="flex items-center gap-2 bg-green-600 px-2.5 py-1.5">
            <h2 id="todays-listings" className="text-[11px] font-black uppercase leading-4 tracking-wide text-[#fff]">
              Today Listed IPOs
            </h2>
            {listings.length ? <span className="text-[11px] font-bold leading-4 text-[#fff]/80">{listings.length} {listings.length === 1 ? "IPO" : "IPOs"}</span> : null}
          </div>
        <div className="px-2.5 py-1">
        {listings.length === 0 ? (
          <p className="py-1 text-sm text-slate-400">No IPO listed today</p>
        ) : (
          <table aria-label="Today's IPO listings" className="w-full max-w-3xl text-xs tabular-nums sm:text-sm">
            <thead>
              <tr className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                <th scope="col" className="py-0.5 pr-2 text-left font-bold">IPO</th>
                <th scope="col" className="whitespace-nowrap px-2 py-0.5 text-right font-bold">Issue Price</th>
                <th scope="col" className="whitespace-nowrap px-2 py-0.5 text-right font-bold">Listing Price</th>
                <th scope="col" className="whitespace-nowrap px-2 py-0.5 text-right font-bold">Gain (₹)</th>
                <th scope="col" className="whitespace-nowrap py-0.5 pl-2 text-right font-bold">Gain (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-green-700/20 border-t border-green-700/20">
              {listings.map((ipo) => (
                <tr key={ipo.slug} className="whitespace-nowrap">
                  <th scope="row" className="w-full max-w-0 truncate py-1 pr-2 text-left font-black">
                    <Link href={`/ipo/${ipo.slug}`} title={ipo.name} className={`${nameTone(ipo.type)} hover:underline`}>{ipo.name}</Link>
                  </th>
                  <td className="px-2 py-1 text-right font-bold text-slate-100">{inr(ipo.issuePrice)}</td>
                  <td className="px-2 py-1 text-right font-bold text-slate-100">
                    {ipo.listingPrice === null ? <span className="text-[11px] font-black uppercase tracking-wide text-yellow-500">Pending</span> : inr(ipo.listingPrice)}
                  </td>
                  <GainCells ipo={ipo} />
                </tr>
              ))}
            </tbody>
          </table>
        )}
        </div>
        </div>
        </div>
      </div>
    </section>
  );
}
