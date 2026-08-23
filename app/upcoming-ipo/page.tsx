import Link from "next/link";
import { connection } from "next/server";
import { DashboardFooter, DashboardHeader } from "@/app/components/DashboardChrome";
import { getIPOsCollection } from "@/lib/ipoRepository";
import { formatIPODate } from "@/lib/formatIPODate";
import { isUpcomingIPO } from "@/lib/allotmentButtonState";

type IPO = {
  name: string;
  slug: string;
  type: string;
  status: string;
  priceBand: string;
  gmp?: string;
  listingGain?: string;
  openDate: string;
  closeDate: string;
  listingDate?: string;
  sentiment?: string;
};

function createSlug(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function typeBadgeColor(type: string) {
  return type.toUpperCase() === "MAINBOARD"
    ? "border-sky-500/30 bg-sky-500/15 text-sky-400"
    : "border-yellow-500/30 bg-yellow-500/15 text-yellow-300";
}

function sentimentBadgeColor(sentiment: string) {
  const value = sentiment.toUpperCase();
  if (value === "BULLISH" || value === "POSITIVE") return "border-green-500/30 bg-green-500/15 text-green-400";
  if (value === "BEARISH" || value === "NEGATIVE") return "border-red-500/30 bg-red-500/15 text-red-400";
  return "border-yellow-500/30 bg-yellow-500/15 text-yellow-300";
}

async function getUpcomingIPOs(): Promise<IPO[]> {
  await connection();

  try {
    const collection = await getIPOsCollection();

    const ipos = await collection
      .find(
        {},
        {
          projection: {
            _id: 0,
            name: 1,
            slug: 1,
            type: 1,
            status: 1,
            openDate: 1,
            closeDate: 1,
            priceBand: 1,
            gmp: 1,
            listingGain: 1,
            listingDate: 1,
            sentiment: 1,
          },
        }
      )
      .sort({ _id: -1 })
      .toArray() as unknown as IPO[];

    return ipos.filter((ipo) => isUpcomingIPO(ipo));
  } catch (error) {
    console.error("Unable to load upcoming IPOs.", error);
    return [];
  }
}

export default async function UpcomingIPOPage() {
  const ipos = await getUpcomingIPOs();

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <DashboardHeader ipos={ipos} />
      <div className="mx-auto max-w-[1200px] px-5 py-12 max-sm:px-4 max-sm:py-8">
        <h1 className="text-4xl font-black max-sm:text-3xl">
          Upcoming <span className="text-green-400">IPO</span>
        </h1>

        <p className="mt-3 text-slate-400">IPOs expected to open soon.</p>

        {ipos.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-slate-800 bg-slate-900 p-10 text-center text-slate-400">
            No Upcoming IPOs available right now.
          </div>
        ) : (
          <div className="mt-8 overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="w-full max-md:overflow-x-auto">
              <table className="w-full table-fixed border-collapse text-[10px] max-md:min-w-[900px] max-md:table-auto sm:text-xs lg:text-sm">
                <colgroup>
                  <col className="w-[18%]" />
                  <col className="w-[10%]" />
                  <col className="w-[11%]" />
                  <col className="w-[9%]" />
                  <col className="w-[12%]" />
                  <col className="w-[16%]" />
                  <col className="w-[12%]" />
                  <col className="w-[12%]" />
                </colgroup>
                <thead className="bg-slate-950">
                  <tr>
                    <th className="border border-slate-700 px-1 py-3 text-left text-[8px] font-black uppercase leading-tight text-slate-500 max-md:sticky max-md:left-0 max-md:z-30 max-md:w-[180px] max-md:min-w-[180px] max-md:bg-slate-950 sm:px-2 sm:text-[9px] lg:px-3 lg:py-4 lg:text-xs">
                      IPO Name
                    </th>
                    <th className="border border-slate-700 px-1 py-3 text-left text-[8px] font-black uppercase leading-tight text-slate-500 sm:px-2 sm:text-[9px] lg:px-3 lg:py-4 lg:text-xs">
                      Type
                    </th>
                    <th className="border border-slate-700 px-1 py-3 text-left text-[8px] font-black uppercase leading-tight text-slate-500 sm:px-2 sm:text-[9px] lg:px-3 lg:py-4 lg:text-xs">
                      Est. Gain %
                    </th>
                    <th className="border border-slate-700 px-1 py-3 text-left text-[8px] font-black uppercase leading-tight text-slate-500 sm:px-2 sm:text-[9px] lg:px-3 lg:py-4 lg:text-xs">
                      GMP
                    </th>
                    <th className="border border-slate-700 px-1 py-3 text-left text-[8px] font-black uppercase leading-tight text-slate-500 sm:px-2 sm:text-[9px] lg:px-3 lg:py-4 lg:text-xs">
                      Price Band
                    </th>
                    <th className="border border-slate-700 px-1 py-3 text-left text-[8px] font-black uppercase leading-tight text-slate-500 sm:px-2 sm:text-[9px] lg:px-3 lg:py-4 lg:text-xs">
                      Open - Close Date
                    </th>
                    <th className="border border-slate-700 px-1 py-3 text-left text-[8px] font-black uppercase leading-tight text-slate-500 sm:px-2 sm:text-[9px] lg:px-3 lg:py-4 lg:text-xs">
                      Listing Date
                    </th>
                    <th className="border border-slate-700 px-1 py-3 text-left text-[8px] font-black uppercase leading-tight text-slate-500 sm:px-2 sm:text-[9px] lg:px-3 lg:py-4 lg:text-xs">
                      Sentiment
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {ipos.map((ipo) => (
                    <tr
                      key={ipo.name}
                      className="transition hover:bg-slate-800/70"
                    >
                      <td className="border border-slate-700 px-1 py-3 font-black leading-tight [overflow-wrap:anywhere] max-md:sticky max-md:left-0 max-md:z-20 max-md:w-[180px] max-md:min-w-[180px] max-md:bg-slate-900 sm:px-2 lg:px-3 lg:py-4">
                        <Link
                          href={`/ipo/${ipo.slug || createSlug(ipo.name)}`}
                          className="transition hover:text-green-400"
                        >
                          {ipo.name}
                        </Link>
                      </td>
                      <td className="border border-slate-700 px-1 py-3 text-center sm:px-2 lg:px-3 lg:py-4">
                        <span
                          className={`inline-block rounded-full border px-1 py-1 text-[7px] font-black leading-tight [overflow-wrap:anywhere] sm:text-[9px] lg:px-2 lg:text-xs ${typeBadgeColor(ipo.type)}`}
                        >
                          {ipo.type}
                        </span>
                      </td>
                      <td className="border border-slate-700 px-1 py-3 text-center sm:px-2 lg:px-3 lg:py-4">
                        <span className="text-2xl font-bold text-green-400">{ipo.listingGain || "--"}</span>
                      </td>
                      <td className="border border-slate-700 px-1 py-3 text-center font-black text-green-400 sm:px-2 lg:px-3 lg:py-4 lg:text-xl">
                        {ipo.gmp || "--"}
                      </td>
                      <td className="border border-slate-700 px-1 py-3 text-center font-bold leading-tight [overflow-wrap:anywhere] sm:px-2 lg:px-3 lg:py-4">
                        {ipo.priceBand || "--"}
                      </td>
                      <td className="border border-slate-700 px-1 py-3 text-center font-semibold leading-tight sm:px-2 lg:px-3 lg:py-4">
                        {formatIPODate(ipo.openDate, "--")} - {formatIPODate(ipo.closeDate, "--")}
                      </td>
                      <td className="border border-slate-700 px-1 py-3 text-center font-semibold leading-tight sm:px-2 lg:px-3 lg:py-4">
                        {formatIPODate(ipo.listingDate, "--")}
                      </td>
                      <td className="border border-slate-700 px-1 py-3 text-center sm:px-2 lg:px-3 lg:py-4">
                        <span className={`inline-block rounded-full border px-3 py-2 text-xs font-black max-sm:px-1 max-sm:py-1 max-sm:text-[7px] ${sentimentBadgeColor(ipo.sentiment || "Neutral")}`}>
                          {ipo.sentiment || "Neutral"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
      <DashboardFooter />
    </main>
  );
}
