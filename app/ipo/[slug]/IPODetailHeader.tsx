"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { brokerLinks } from "@/lib/brokerLinks";

const navigation = [
  { href: "/", label: "Home" },
  { href: "/ipo-gmp", label: "IPO GMP" },
  { href: "/mainboard-ipo", label: "Mainboard IPO" },
  { href: "/sme-ipo", label: "SME IPO" },
  { href: "/upcoming-ipo", label: "Upcoming IPO" },
  { href: "/market-news", label: "Market News" },
  { href: "/allotment-status", label: "Allotment Status", accent: true },
] as const;

export default function IPODetailHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [applyOpen, setApplyOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
      <div className="mobile-safe-area mx-auto flex max-w-[1500px] items-center justify-between gap-5 px-5 py-5 max-lg:justify-start max-lg:gap-2 max-lg:py-3 max-sm:gap-1.5">
        <div className="relative lg:hidden">
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            className="flex min-h-12 min-w-12 items-center justify-center rounded-lg p-2 text-2xl transition active:scale-95 hover:bg-slate-800"
          >
            ☰
          </button>
        </div>

        <Link href="/" className="shrink-0 whitespace-nowrap text-3xl font-black tracking-tight max-md:text-2xl max-sm:text-lg">
          <span className="text-green-400">IPO</span>Web.in
        </Link>

        <nav className="ml-auto hidden items-center gap-6 font-bold text-white lg:flex">
          {navigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={"accent" in item && item.accent ? "text-yellow-400 hover:text-yellow-300" : "hover:text-green-400"}
            >
              {item.href === "/mainboard-ipo" ? (
                <>Mainboard <span className="text-sky-400">IPO</span></>
              ) : item.label}
            </Link>
          ))}
        </nav>

        <div className="relative max-lg:ml-auto">
          <button
            type="button"
            onClick={() => setApplyOpen(!applyOpen)}
            className="min-h-12 whitespace-nowrap rounded-lg bg-green-500 px-5 py-2.5 font-black text-slate-950 transition active:scale-95 hover:bg-green-400 max-sm:px-2 max-sm:text-[11px]"
          >
            Apply IPO
          </button>

          {applyOpen && (
            <div className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-slate-700 bg-slate-900 p-2 shadow-2xl">
              {brokerLinks.map((broker) => (
                <a
                  key={broker.name}
                  href={broker.url || undefined}
                  target={broker.url ? "_blank" : undefined}
                  rel={broker.url ? "noopener noreferrer" : undefined}
                  aria-disabled={!broker.url}
                  tabIndex={broker.url ? undefined : -1}
                  onClick={broker.url ? undefined : (event) => event.preventDefault()}
                  className="flex items-center gap-3 rounded-lg px-3 py-3 font-bold text-white transition hover:bg-slate-800"
                >
                  <span className="flex size-[22px] min-w-[22px] shrink-0 items-center justify-center">
                    <Image src={broker.logo} alt={broker.name} width={22} height={22} className="size-[22px] object-contain" />
                  </span>
                  {broker.name}
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      {menuOpen && (
        <nav aria-label="Mobile navigation" className="mobile-safe-area border-t border-slate-800 bg-slate-950 px-5 py-4 font-bold text-white lg:hidden">
          <div className="flex flex-col gap-1">
            {navigation.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className={`rounded-lg px-3 py-2 transition hover:bg-slate-900 ${"accent" in item && item.accent ? "text-yellow-400" : "hover:text-green-400"}`}
              >
                {item.href === "/mainboard-ipo" ? (
                  <>Mainboard <span className="text-sky-400">IPO</span></>
                ) : item.label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
