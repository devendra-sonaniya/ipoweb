"use client";

import { useEffect, useMemo, useState } from "react";
import {
  getAllotmentButtonState,
  parseIPODate,
  type AllotmentButtonIPO,
} from "@/lib/allotmentButtonState";
import { formatIPODate } from "@/lib/formatIPODate";
import { deriveGMPMetrics } from "@/lib/homepageIPO";
import { DashboardFooter, DashboardHeader } from "@/app/components/DashboardChrome";

type IPO = AllotmentButtonIPO & {
  name: string;
  listingGain?: string;
  allotmentDate?: string;
  listingDate?: string;
  registrar?: string;
  slug?: string;
  type?: string;
  priceBand?: string;
  gmp?: string;
  gmpHistory?: Array<{ date: string; value: string }>;
};

export default function AllotmentStatusPage() {
  const [ipos, setIpos] = useState<IPO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [allotmentTodayOnly, setAllotmentTodayOnly] = useState(false);

  useEffect(() => {
    async function loadIPOs() {
      try {
        const response = await fetch("/api/ipos", { cache: "no-store" });
        const data = await response.json();

        if (!response.ok || !Array.isArray(data)) {
          throw new Error(data?.message || "Unable to load IPO allotment data.");
        }

        setIpos(data.map((ipo: IPO) => {
          const metrics = deriveGMPMetrics(ipo);
          return { ...ipo, listingGain: metrics.estimatedGain || ipo.listingGain };
        }));
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Unable to load IPO allotment data."
        );
      } finally {
        setLoading(false);
      }
    }

    loadIPOs();
  }, []);

  const displayedIPOs = useMemo(() => {
    if (!allotmentTodayOnly) return ipos;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return ipos.filter((ipo) => parseIPODate(ipo.allotmentDate)?.getTime() === today.getTime());
  }, [allotmentTodayOnly, ipos]);

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <DashboardHeader ipos={ipos} />
      <section className="border-b border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950">
        <div className="mx-auto max-w-[1500px] px-5 py-12 max-sm:px-4 max-sm:py-8">
          <p className="font-bold uppercase tracking-wider text-green-400">
            IPOWEB.IN
          </p>
          <h1 className="mt-2 text-4xl font-black uppercase sm:text-5xl">
            IPO Allotment Status
          </h1>
          <p className="mt-4 max-w-2xl text-slate-300">
            Check IPO allotment details directly with the official registrar.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-[1500px] px-5 py-10 max-sm:px-4 max-sm:py-8">
        {!loading && !error && ipos.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter IPO allotments">
            <button
              type="button"
              aria-pressed={!allotmentTodayOnly}
              onClick={() => setAllotmentTodayOnly(false)}
              className={`rounded-lg border px-5 py-2.5 text-xs font-black transition ${!allotmentTodayOnly ? "border-green-500 bg-green-500 text-slate-950" : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"}`}
            >
              ALL
            </button>
            <button
              type="button"
              aria-pressed={allotmentTodayOnly}
              onClick={() => setAllotmentTodayOnly(true)}
              className={`rounded-lg border px-5 py-2.5 text-xs font-black transition ${allotmentTodayOnly ? "border-green-500 bg-green-500 text-slate-950" : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"}`}
            >
              ALLOTMENT TODAY
            </button>
          </div>
        )}
        {loading ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-10 text-center">
            Loading allotment status...
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-10 text-center text-red-200">
            {error}
          </div>
        ) : displayedIPOs.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-10 text-center text-slate-400">
            {ipos.length === 0 ? "No IPOs are available right now." : "No IPO allotments are scheduled for today."}
          </div>
        ) : (
          <div data-ipo-table-container className="overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="mobile-table-scroll overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead className="bg-slate-950">
                  <tr className="border-b border-slate-700">
                    <th className="border border-slate-700 px-6 py-5 text-xs font-black uppercase text-slate-500 max-md:sticky max-md:left-0 max-md:z-30 max-md:w-[180px] max-md:min-w-[180px] max-md:bg-slate-950">
                      IPO Name
                    </th>
                    <th className="border border-slate-700 px-6 py-5 text-xs font-black uppercase text-slate-500">
                      Est. Listing Gain
                    </th>
                    <th className="border border-slate-700 px-6 py-5 text-xs font-black uppercase text-slate-500">
                      Listing Date
                    </th>
                    <th className="border border-slate-700 px-6 py-5 text-xs font-black uppercase text-slate-500">
                      Allotment Status
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {displayedIPOs.map((ipo) => {
                    const allotmentButton = getAllotmentButtonState(ipo);

                    return (
                      <tr
                        key={ipo.name}
                        className="border-b border-slate-800 last:border-b-0 hover:bg-slate-800/70"
                      >
                        <td className="border border-slate-700 px-6 py-5 text-lg font-black text-white max-md:sticky max-md:left-0 max-md:z-20 max-md:w-[180px] max-md:min-w-[180px] max-md:bg-slate-900">
                          {ipo.name}
                        </td>
                        <td className="border border-slate-700 px-6 py-5 font-bold text-green-400">
                          {ipo.listingGain || "--"}
                        </td>
                        <td className="whitespace-nowrap border border-slate-700 px-6 py-5 text-slate-300">
                          {formatIPODate(ipo.listingDate, "--")}
                        </td>
                        <td className="border border-slate-700 px-6 py-5">
                          {allotmentButton.kind === "available" ? (
                            <a
                              href={allotmentButton.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex rounded-lg bg-green-500 px-4 py-2.5 text-sm font-black text-slate-950 transition hover:bg-green-400"
                            >
                              Allotment Status
                            </a>
                          ) : allotmentButton.kind === "soon" ? (
                            <button
                              type="button"
                              disabled
                              className="inline-flex rounded-lg bg-yellow-400 px-4 py-2.5 text-sm font-black text-black transition disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              Allotment Soon
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
      <DashboardFooter />
    </main>
  );
}
