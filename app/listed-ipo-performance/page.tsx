"use client";

import { useEffect, useMemo, useState } from "react";
import { DashboardFooter, DashboardHeader } from "@/app/components/DashboardChrome";
import {
  calculateListingGain,
  parseIPOAmount,
} from "@/lib/listingPerformance";
import { formatIPODate } from "@/lib/formatIPODate";

type IPO = {
  name: string;
  type: string;
  status: string;
  priceBand: string;
  listingPrice?: string;
  listingDate?: string;
};

type IPOTypeFilter = "ALL" | "MAINBOARD" | "SME";

const filters: { value: IPOTypeFilter; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "MAINBOARD", label: "Mainboard" },
  { value: "SME", label: "SME" },
];

function formatAmount(value?: string) {
  const amount = parseIPOAmount(value);
  return amount === null ? "--" : `₹${amount.toLocaleString("en-IN")}`;
}

function typeBadgeColor(type: string) {
  return type.toUpperCase().includes("MAINBOARD")
    ? "border-sky-500/30 bg-sky-500/15 text-sky-400"
    : "border-yellow-500/30 bg-yellow-500/15 text-yellow-400";
}

export default function ListedIPOPerformancePage() {
  const [ipos, setIpos] = useState<IPO[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<IPOTypeFilter>("ALL");

  useEffect(() => {
    async function loadIPOs() {
      try {
        const response = await fetch("/api/ipos", { cache: "no-store" });
        const data = await response.json();
        const list = Array.isArray(data) ? (data as IPO[]) : [];

        setIpos(
          list.filter((ipo) => ipo.status?.trim().toUpperCase() === "LISTED")
        );
      } catch {
        setIpos([]);
      } finally {
        setLoading(false);
      }
    }

    loadIPOs();
  }, []);

  const filteredIPOs = useMemo(() => {
    if (activeFilter === "ALL") return ipos;

    return ipos.filter((ipo) => {
      const type = ipo.type?.trim().toUpperCase() || "";
      return activeFilter === "MAINBOARD"
        ? type.includes("MAINBOARD")
        : type.includes("SME");
    });
  }, [activeFilter, ipos]);

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <DashboardHeader ipos={ipos} />
      <div className="mx-auto max-w-[1450px] px-5 py-12 max-sm:px-4 max-sm:py-8">
        <h1 className="text-4xl font-black max-sm:text-3xl">
          Listed IPO <span className="text-green-400">Performance</span>
        </h1>

        <p className="mt-3 text-slate-400">
          Compare issue prices, listing prices and actual listing gains.
        </p>

        {loading ? (
          <div className="mt-10 rounded-2xl border border-slate-800 bg-slate-900 p-10 text-center">
            Loading Listed IPOs...
          </div>
        ) : ipos.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-slate-800 bg-slate-900 p-10 text-center text-slate-400">
            No listed IPOs available right now.
          </div>
        ) : (
          <>
            <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Filter Listed IPOs by type">
              {filters.map((filter) => (
                <button
                  key={filter.value}
                  type="button"
                  onClick={() => setActiveFilter(filter.value)}
                  aria-pressed={activeFilter === filter.value}
                  className={`rounded-lg border px-5 py-2.5 text-xs font-black transition ${
                    activeFilter === filter.value
                      ? "border-green-500 bg-green-500 text-slate-950"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
                  }`}
                >
                  {filter.label}
                </button>
              ))}
            </div>

          <div className="mt-4 overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="mobile-table-scroll overflow-x-auto">
              <table className="w-full min-w-[1000px] text-left">
                <thead className="bg-slate-950">
                  <tr>
                    {[
                      "IPO Name",
                      "Type",
                      "Price Band",
                      "Issue Price",
                      "Listing Price",
                      "Listing Gain %",
                      "Listing Date",
                    ].map((heading) => (
                      <th
                        key={heading}
                        className={`border border-slate-700 px-6 py-5 text-xs font-black uppercase text-slate-500 ${heading === "IPO Name" ? "max-md:sticky max-md:left-0 max-md:z-30 max-md:w-[180px] max-md:min-w-[180px] max-md:bg-slate-950" : ""}`}
                      >
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {filteredIPOs.map((ipo) => {
                    const listingGain = calculateListingGain(
                      ipo.priceBand,
                      ipo.listingPrice
                    );

                    return (
                      <tr
                        key={ipo.name}
                        className="transition hover:bg-slate-800/70"
                      >
                        <td className="border border-slate-700 px-6 py-6 font-black max-md:sticky max-md:left-0 max-md:z-20 max-md:w-[180px] max-md:min-w-[180px] max-md:bg-slate-900">{ipo.name}</td>
                        <td className="border border-slate-700 px-6 py-6">
                          <span
                            className={`rounded-full border px-3 py-2 text-xs font-black ${typeBadgeColor(ipo.type)}`}
                          >
                            {ipo.type}
                          </span>
                        </td>
                        <td className="whitespace-nowrap border border-slate-700 px-6 py-6 font-bold">
                          {ipo.priceBand || "--"}
                        </td>
                        <td className="whitespace-nowrap border border-slate-700 px-6 py-6 font-bold">
                          {formatAmount(ipo.priceBand)}
                        </td>
                        <td className="whitespace-nowrap border border-slate-700 px-6 py-6 font-black text-green-400">
                          {formatAmount(ipo.listingPrice)}
                        </td>
                        <td
                          className={`whitespace-nowrap border border-slate-700 px-6 py-6 text-xl font-black ${
                            listingGain !== null && listingGain < 0
                              ? "text-red-400"
                              : "text-green-400"
                          }`}
                        >
                          {listingGain === null
                            ? "--"
                            : `${listingGain >= 0 ? "+" : ""}${listingGain.toFixed(2)}%`}
                        </td>
                        <td className="whitespace-nowrap border border-slate-700 px-6 py-6 font-semibold">
                          {formatIPODate(ipo.listingDate, "--")}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
            {filteredIPOs.length === 0 && (
              <p className="p-10 text-center text-slate-400">
                No {activeFilter === "ALL" ? "" : `${filters.find((filter) => filter.value === activeFilter)?.label} `}listed IPOs available right now.
              </p>
            )}
          </>
        )}
      </div>
      <DashboardFooter />
    </main>
  );
}
