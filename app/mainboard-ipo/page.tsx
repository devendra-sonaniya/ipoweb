"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { DashboardFooter, DashboardHeader } from "@/app/components/DashboardChrome";
import { getIPOStatus, parseIPODate } from "@/lib/allotmentButtonState";
import { formatIPODate } from "@/lib/formatIPODate";

type IPO = {
  name: string;
  slug?: string;
  type: string;
  status: string;
  priceBand: string;
  gmp: string;
  listingGain: string;
  subscription: string;
  openDate: string;
  closeDate: string;
  listingDate?: string;
  sentiment?: string;
};

type IPOFilter = "ALL" | "UPCOMING" | "OPEN" | "CLOSE_TODAY" | "LISTED";

const filters: { value: IPOFilter; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "UPCOMING", label: "Upcoming" },
  { value: "OPEN", label: "Open" },
  { value: "CLOSE_TODAY", label: "Close Today" },
  { value: "LISTED", label: "Listed" },
];

function createSlug(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function sentimentBadgeColor(value: string) {
  const text = value.toUpperCase();

  if (text === "POSITIVE") {
    return "bg-green-500/15 text-green-400 border-green-500/30";
  }
  if (text === "NEGATIVE") {
    return "bg-red-500/15 text-red-400 border-red-500/30";
  }
  return "bg-yellow-500/15 text-yellow-300 border-yellow-500/30";
}

export default function MainboardIPOPage() {
  const [ipos, setIpos] = useState<IPO[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<IPOFilter>("ALL");

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/ipos", {
          cache: "no-store",
        });

        const data = await res.json();

        const list = Array.isArray(data) ? data : [];

        setIpos(
          list.filter(
            (ipo: IPO) =>
              ipo.type?.toUpperCase() === "MAINBOARD"
          )
        );
      } catch {
        setIpos([]);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, []);

  const filteredIPOs = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return ipos.filter((ipo) => {
      if (activeFilter === "ALL") return true;

      if (activeFilter === "CLOSE_TODAY") {
        return parseIPODate(ipo.closeDate)?.getTime() === today.getTime();
      }

      return getIPOStatus(ipo) === activeFilter;
    });
  }, [activeFilter, ipos]);

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <DashboardHeader ipos={ipos} />
      <div className="mx-auto max-w-[1450px] px-5 py-12 max-sm:px-4 max-sm:py-8">
        <h1 className="text-4xl font-black max-sm:text-3xl">
          Mainboard <span className="text-green-400">IPO</span>
        </h1>

        <p className="mt-3 text-slate-400">
          All mainboard IPOs listed on BSE / NSE.
        </p>

        {loading ? (
          <div className="mt-10 rounded-2xl border border-slate-800 bg-slate-900 p-10 text-center">
            Loading Mainboard IPOs...
          </div>
        ) : ipos.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-slate-800 bg-slate-900 p-10 text-center text-slate-400">
            No Mainboard IPOs available right now.
          </div>
        ) : (
          <>
            <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Filter Mainboard IPOs by status">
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

              <table className="w-full min-w-[1100px]">

                <thead className="bg-slate-950">
                  <tr>
                    <th className="border border-slate-700 px-6 py-5 text-left text-xs font-black uppercase text-slate-500 max-md:sticky max-md:left-0 max-md:z-30 max-md:w-[180px] max-md:min-w-[180px] max-md:bg-slate-950">IPO NAME</th>
                    <th className="border border-slate-700 px-6 py-5 text-left text-xs font-black uppercase text-slate-500">EST. GAIN</th>
                    <th className="border border-slate-700 px-6 py-5 text-left text-xs font-black uppercase text-slate-500">GMP</th>
                    <th className="border border-slate-700 px-6 py-5 text-left text-xs font-black uppercase text-slate-500">PRICE BAND</th>
                    <th className="border border-slate-700 px-6 py-5 text-left text-xs font-black uppercase text-slate-500">OPEN DATE</th>
                    <th className="border border-slate-700 px-6 py-5 text-left text-xs font-black uppercase text-slate-500">CLOSE DATE</th>
                    <th className="border border-slate-700 px-6 py-5 text-left text-xs font-black uppercase text-slate-500">LISTING DATE</th>
                    <th className="border border-slate-700 px-6 py-5 text-left text-xs font-black uppercase text-slate-500">SENTIMENT</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredIPOs.map((ipo) => (
                    <tr
                      key={ipo.name}
                      className="cursor-pointer transition hover:bg-slate-800/70"
                    >
                      <td className="border border-slate-700 px-6 py-6 font-black max-md:sticky max-md:left-0 max-md:z-20 max-md:w-[180px] max-md:min-w-[180px] max-md:bg-slate-900">
                        <Link href={`/ipo/${ipo.slug || createSlug(ipo.name)}`}>
                          {ipo.name}
                        </Link>
                      </td>
                      <td className="border border-slate-700 px-6 py-6 font-bold text-green-400">{ipo.listingGain || "--"}</td>
                      <td className="border border-slate-700 px-6 py-6 text-xl font-black text-green-400">{ipo.gmp || "--"}</td>
                      <td className="whitespace-nowrap border border-slate-700 px-6 py-6 font-bold">{ipo.priceBand || "--"}</td>
                      <td className="whitespace-nowrap border border-slate-700 px-6 py-6">{formatIPODate(ipo.openDate)}</td>
                      <td className="whitespace-nowrap border border-slate-700 px-6 py-6">{formatIPODate(ipo.closeDate)}</td>
                      <td className="whitespace-nowrap border border-slate-700 px-6 py-6">{formatIPODate(ipo.listingDate, "--")}</td>
                      <td className="border border-slate-700 px-6 py-6">
                        <span className={`rounded-full border px-3 py-2 text-xs font-black ${sentimentBadgeColor(ipo.sentiment || "Neutral")}`}>
                          {ipo.sentiment || "Neutral"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>

              </table>

            </div>

          </div>
            {filteredIPOs.length === 0 && (
              <p className="p-10 text-center text-slate-400">
                No {filters.find((filter) => filter.value === activeFilter)?.label} Mainboard IPOs available right now.
              </p>
            )}
          </>
        )}

      </div>
      <DashboardFooter />
    </main>
  );
}
