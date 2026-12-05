"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { DashboardFooter, DashboardHeader } from "@/app/components/DashboardChrome";
import { getRegistrarLink } from "@/lib/registrarLinks";
import { formatIPODate } from "@/lib/formatIPODate";

type IPO = {
  name: string;
  allotmentDate: string;
  registrar: string;
};

function AllotmentIntro() {
  return <div className="text-left lg:mx-auto lg:w-[85%]"><h1 className="text-4xl font-black text-green-400 max-sm:text-3xl">IPO Allotment Status</h1><p className="mt-3 max-w-3xl leading-7 text-slate-400">Check IPO allotment status today using the available allotment date, official registrar link and listing schedule for each IPO. The registrar website may request your PAN, application number or DP/client ID.</p><nav aria-label="Related IPO pages" className="mt-5 flex flex-wrap gap-4 text-sm font-bold">{[["Current IPOs", "/current-ipo"], ["IPO Subscription", "/ipo-subscription"], ["IPO GMP Today", "/ipo-gmp"], ["Listed IPOs", "/ipo-listing"]].map(([label, href]) => <Link key={href} href={href} className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-black text-green-400 transition hover:border-green-400 hover:bg-slate-800">{label}</Link>)}</nav></div>;
}

export default function IPOAllotmentStatusPage() {
  const [ipos, setIpos] = useState<IPO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/ipos", {
          cache: "no-store",
        });

        const data = await res.json();
        setIpos(Array.isArray(data) ? data : []);
      } catch {
        setIpos([]);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, []);

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-950 text-white">
      <DashboardHeader ipos={ipos} />
        <div className="mx-auto max-w-[1500px] px-5 py-10 max-md:px-3 max-sm:py-8">
          <AllotmentIntro />
          <p className="mt-8 text-slate-400">Loading IPO allotment data...</p>
        </div>
        <DashboardFooter />
    </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <DashboardHeader ipos={ipos} />
      <div className="mx-auto max-w-[1500px] px-5 py-10 max-md:px-3 max-sm:py-8">

        <AllotmentIntro />

        <div data-ipo-table-container className="mobile-table-shell mt-8 overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
          <div className="mobile-table-scroll overflow-x-auto">
          <table className="w-full border-collapse text-left max-md:min-w-[700px]">
            <thead className="bg-slate-950">
              <tr>
                <th className="border border-slate-700 px-[18px] py-4 text-left text-xs font-black uppercase text-slate-500 max-md:sticky max-md:left-0 max-md:z-30 max-md:w-[180px] max-md:min-w-[180px] max-md:bg-slate-950">IPO Name</th>
                <th className="border border-slate-700 px-[18px] py-4 text-left text-xs font-black uppercase text-slate-500">Allotment Date</th>
                <th className="border border-slate-700 px-[18px] py-4 text-left text-xs font-black uppercase text-slate-500">Registrar</th>
                <th className="w-px whitespace-nowrap border border-slate-700 px-[18px] py-4 text-left text-xs font-black uppercase text-slate-500">Check Status</th>
              </tr>
            </thead>

            <tbody>
              {ipos.map((ipo) => (
                <tr
                  key={ipo.name}
                  className="border-b border-slate-800 transition hover:bg-slate-800/70"
                >
                  <td className="border border-slate-700 px-[18px] py-3 font-semibold max-md:sticky max-md:left-0 max-md:z-20 max-md:w-[180px] max-md:min-w-[180px] max-md:bg-slate-900">
                    {ipo.name}
                  </td>

                  <td className="border border-slate-700 px-[18px] py-3">
                    {formatIPODate(ipo.allotmentDate)}
                  </td>

                  <td className="border border-slate-700 px-[18px] py-3">
                    {ipo.registrar}
                  </td>

                  <td className="whitespace-nowrap border border-slate-700 px-[18px] py-3">
                    <a
                      href={getRegistrarLink(ipo.registrar)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="whitespace-nowrap rounded-lg bg-green-600 px-4 py-2 text-sm font-bold text-white hover:bg-green-700"
                    >
                      Check Allotment
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>

      </div>
      <DashboardFooter />
    </main>
  );
}
