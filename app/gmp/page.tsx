"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { FaInstagram, FaTelegramPlane, FaWhatsapp, FaYoutube } from "react-icons/fa";
import { FaXTwitter, FaLinkedin } from "react-icons/fa6";
import { formatIPODate } from "@/lib/formatIPODate";
import { brokerLinks } from "@/lib/brokerLinks";
import { profileContactLinks } from "@/lib/profileContactLinks";
import { socialLinks } from "@/lib/socialLinks";

type IPO = {
  name: string;
  slug?: string;
  type: string;
  gmp: string;
  priceBand: string;
  listingGain: string;
  openDate: string;
  closeDate: string;
  listingDate: string;
  sentiment: string;
  status: string;
  lastUpdated?: string;
};

type IPOFilter = "ALL" | "MAINBOARD" | "SME";

const filters: IPOFilter[] = ["ALL", "MAINBOARD", "SME"];

const primaryNavigation = [
  { href: "/", label: "Home" },
  { href: "/ipo-gmp", label: "IPO GMP" },
  { href: "/mainboard-ipo", label: "Mainboard IPO" },
  { href: "/sme-ipo", label: "SME IPO" },
  { href: "/upcoming-ipo", label: "Upcoming IPO" },
  { href: "/allotment-status", label: "Allotment Status", accent: "yellow" },
] as const;

const hamburgerNavigation = [
  { href: "/allotment-status", label: "IPO Allotment Status", icon: "📋", accent: "yellow" },
  { href: "/ipo-calendar", label: "IPO Calendar", icon: "📅" },
  { href: "/listed-ipo-performance", label: "Listed IPO Performance", icon: "📈" },
  { href: "/ipo-faq", label: "FAQs", icon: "❓" },
] as const;

const subscribeToTheme = (onStoreChange: () => void) => {
  window.addEventListener("ipoweb-theme-change", onStoreChange);
  return () => window.removeEventListener("ipoweb-theme-change", onStoreChange);
};

const getCurrentTheme = () => document.documentElement.classList.contains("dark");
const getServerTheme = () => false;

function createSlug(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export default function GMPPage() {
  const router = useRouter();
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

        setIpos(Array.isArray(data) ? data : []);
      } catch {
        setIpos([]);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, []);

  const filteredIPOs = useMemo(() => {
    if (activeFilter === "ALL") return ipos;
    return ipos.filter((ipo) =>
      activeFilter === "MAINBOARD"
        ? isMainboard(ipo.type)
        : ipo.type.trim().toUpperCase().includes("SME"),
    );
  }, [activeFilter, ipos]);

  const lastUpdate = useMemo(() => getLatestGMPUpdate(ipos), [ipos]);

  function getIPOPath(ipo: IPO) {
    return `/ipo/${ipo.slug || createSlug(ipo.name)}`;
  }

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <HomepageHeader ipos={ipos} />
      <div className="mx-auto max-w-[1200px] px-5 py-12 max-sm:px-4 max-sm:py-8">
        <h1 className="flex items-center gap-3 text-4xl font-black max-sm:text-3xl">
          <span className="size-3 shrink-0 animate-pulse rounded-full bg-green-400 shadow-[0_0_10px_rgba(74,222,128,0.55)]" aria-hidden="true" />
          <span>IPO <span className="text-green-400">GMP Live</span></span>
        </h1>
        <p className="mt-3 text-slate-400">Live grey market premium tracker for all IPOs.</p>

        {loading ? (
          <div className="mt-10 rounded-2xl border border-slate-800 bg-slate-900 p-10 text-center">
            Loading GMP data...
          </div>
        ) : (
          <>
            <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter IPOs by type">
                {filters.map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setActiveFilter(filter)}
                  aria-pressed={activeFilter === filter}
                  className={`rounded-lg border px-5 py-2.5 text-xs font-black transition ${
                    activeFilter === filter
                      ? filter === "MAINBOARD"
                        ? "border-sky-500/40 bg-sky-500/20 text-sky-400"
                        : filter === "SME"
                          ? "border-yellow-500/40 bg-yellow-500/20 text-yellow-300"
                          : "border-green-500 bg-green-500 text-slate-950"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
                  }`}
                >
                  {filter}
                </button>
                ))}
              </div>
              <p className="text-xs font-bold text-blue-300">
                Last Update: {lastUpdate}
              </p>
            </div>

            <div data-ipo-table-container className="mt-4 overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
              <div className="w-full max-md:overflow-x-auto">
                <table className="w-full table-fixed border-collapse text-[11px] max-md:min-w-[1000px] max-md:table-auto sm:text-xs lg:text-sm">
                  <colgroup>
                    <col className="w-[16%]" />
                    <col className="w-[10%]" />
                    <col className="w-[10%]" />
                    <col className="w-[8%]" />
                    <col className="w-[11%]" />
                    <col className="w-[15%]" />
                    <col className="w-[11%]" />
                    <col className="w-[9%]" />
                    <col className="w-[10%]" />
                  </colgroup>
                  <thead className="bg-slate-950">
                    <tr>
                      {["IPO Name", "Type", "Est. Gain %", "GMP", "Price Band", "Open – Close Date", "Listing Date", "Sentiment", "Status"].map((heading) => (
                        <th key={heading} className={`border border-slate-700 px-1 py-3 text-left text-[8px] font-black uppercase leading-tight text-slate-500 [overflow-wrap:anywhere] sm:px-2 sm:text-[9px] lg:px-3 lg:py-4 lg:text-[10px] ${heading === "IPO Name" ? "max-md:sticky max-md:left-0 max-md:z-30 max-md:w-[180px] max-md:min-w-[180px] max-md:bg-slate-950" : ""}`}>
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredIPOs.map((ipo) => {
                      const path = getIPOPath(ipo);
                      return (
                        <tr
                          key={ipo.slug || ipo.name}
                          tabIndex={0}
                          onClick={(event) => {
                            if ((event.target as HTMLElement).closest("a, button")) return;
                            router.push(path);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              router.push(path);
                            }
                          }}
                          className="cursor-pointer transition hover:bg-slate-800/70 focus-visible:bg-slate-800/70 focus-visible:outline-none"
                        >
                          <td className="border border-slate-700 px-1 py-3 font-black leading-tight [overflow-wrap:anywhere] max-md:sticky max-md:left-0 max-md:z-20 max-md:w-[180px] max-md:min-w-[180px] max-md:bg-slate-900 sm:px-2 lg:px-3 lg:py-4">
                            <Link href={path} className="hover:text-green-400">{ipo.name}</Link>
                          </td>
                          <td className="border border-slate-700 px-1 py-3 text-center sm:px-2 lg:px-3 lg:py-4">
                            <span className={`inline-block rounded-full border px-1 py-1 text-[7px] font-black leading-tight [overflow-wrap:anywhere] sm:text-[9px] lg:px-2 lg:text-xs ${typeColor(ipo.type)}`}>
                              {isMainboard(ipo.type) ? <>MAIN<br />BOARD</> : ipo.type.trim().toUpperCase().includes("SME") ? "SME" : "--"}
                            </span>
                          </td>
                          <td className="border border-slate-700 px-1 py-3 text-center sm:px-2 lg:px-3 lg:py-4">
                            <span className="font-black text-green-400 lg:text-lg">{ipo.listingGain || "--"}</span>
                          </td>
                          <td className="border border-slate-700 px-1 py-3 text-center font-black text-green-400 sm:px-2 lg:px-3 lg:py-4 lg:text-lg">{ipo.gmp || "--"}</td>
                          <td className="border border-slate-700 px-1 py-3 text-center font-bold leading-tight [overflow-wrap:anywhere] sm:px-2 lg:px-3 lg:py-4">{ipo.priceBand || "--"}</td>
                          <td className="border border-slate-700 px-1 py-3 text-center font-semibold leading-tight sm:px-2 lg:px-3 lg:py-4">
                            {formatIPODate(ipo.openDate, "--")} – {formatIPODate(ipo.closeDate, "--")}
                          </td>
                          <td className="border border-slate-700 px-1 py-3 text-center font-semibold leading-tight sm:px-2 lg:px-3 lg:py-4">{formatIPODate(ipo.listingDate, "--")}</td>
                          <td className="border border-slate-700 px-1 py-3 text-center sm:px-2 lg:px-3 lg:py-4">
                            <span
                              className={`inline-block size-4 rounded-full ${sentimentColor(ipo.sentiment || "NEUTRAL")}`}
                              role="img"
                              aria-label={`${ipo.sentiment || "Neutral"} sentiment`}
                              title={`${ipo.sentiment || "Neutral"} sentiment`}
                            />
                          </td>
                          <td className="border border-slate-700 px-1 py-3 text-center sm:px-2 lg:px-3 lg:py-4">
                            <span className={`inline-block rounded-full border px-1 py-1 text-[7px] font-black leading-tight [overflow-wrap:anywhere] sm:text-[9px] lg:px-2 lg:text-xs ${statusColor(ipo.status || "")}`}>{ipo.status || "--"}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {filteredIPOs.length === 0 && (
                  <p className="p-10 text-center text-slate-400">
                    No {activeFilter === "ALL" ? "" : `${activeFilter} `}IPOs available right now.
                  </p>
                )}
              </div>
            </div>

            <p className="mt-3 text-xs leading-5 text-slate-500">
              GMP (Grey Market Premium) is an unofficial market indicator and may change frequently. GMP is not an official exchange price and does not guarantee the actual listing price or listing gains.
            </p>
          </>
        )}
      </div>
      <HomepageFooter />
    </main>
  );
}

function HomepageHeader({ ipos }: { ipos: IPO[] }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [applyOpen, setApplyOpen] = useState(false);
  const [search, setSearch] = useState("");
  const darkMode = useSyncExternalStore(subscribeToTheme, getCurrentTheme, getServerTheme);
  const matchingIPOs = useMemo(() => {
    const key = search.trim().toLowerCase();
    if (!key) return [];
    return ipos.filter((ipo) => ipo.name.toLowerCase().includes(key));
  }, [ipos, search]);

  useEffect(() => {
    if (!menuOpen || window.innerWidth >= 1024) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  const toggleTheme = () => {
    const nextDarkMode = !darkMode;
    document.documentElement.classList.toggle("dark", nextDarkMode);
    document.documentElement.dataset.theme = nextDarkMode ? "dark" : "light";
    localStorage.setItem("ipoweb-theme", nextDarkMode ? "dark" : "light");
    window.dispatchEvent(new Event("ipoweb-theme-change"));
  };

  const openSearchResult = (ipo: IPO) => {
    window.location.href = `/ipo/${ipo.slug || createSlug(ipo.name)}`;
  };

  return (
    <header className="sticky top-0 z-50 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
      <div className="mobile-safe-area mx-auto flex max-w-[1500px] items-center justify-between gap-5 px-5 py-5 max-lg:justify-start max-lg:gap-2 max-lg:py-3 max-sm:gap-1.5">
        <div className="relative">
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            className="flex min-h-12 min-w-12 items-center justify-center rounded-lg p-2 text-2xl transition active:scale-95 hover:bg-slate-800"
          >
            ☰
          </button>
          {menuOpen && (
            <div className="absolute left-0 top-full mt-2 w-64 rounded-xl border border-slate-700 bg-slate-900 p-2 shadow-2xl max-lg:hidden">
              {hamburgerNavigation.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={`block rounded-lg px-3 py-3 font-bold transition hover:bg-slate-800 ${
                    "accent" in item && item.accent === "yellow"
                      ? "text-yellow-400 hover:text-yellow-300"
                      : "text-white"
                  }`}
                >
                  {item.icon} {item.label}
                </Link>
              ))}
              <div className="mt-2 border-t border-slate-800 pt-2">
                <button onClick={toggleTheme} className="flex w-full items-center justify-between rounded-lg px-3 py-3 font-bold text-white transition hover:bg-slate-800">
                  <span>{darkMode ? "🌙 Dark Mode" : "☀️ Light Mode"}</span>
                  <span className="text-sm text-slate-400">{darkMode ? "ON" : "OFF"}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <Link href="/" className="shrink-0 whitespace-nowrap text-3xl font-black tracking-tight max-md:text-2xl max-sm:text-lg">
          <span className="text-green-400">IPO</span>Web.in
        </Link>

        <div className="hidden flex-1 md:block">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && matchingIPOs[0]) openSearchResult(matchingIPOs[0]);
            }}
            placeholder="Search IPO..."
            className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 outline-none transition focus:border-green-400"
          />
        </div>

        <nav className="hidden items-center gap-6 font-bold text-white lg:flex">
          {primaryNavigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={"accent" in item && item.accent === "yellow" ? "text-yellow-400 hover:text-yellow-300" : "hover:text-green-400"}
            >
              {item.href === "/mainboard-ipo" ? <>Mainboard <span className="text-sky-400">IPO</span></> : item.label}
            </Link>
          ))}
        </nav>

        <div className="relative max-lg:ml-auto">
          <button onClick={() => setApplyOpen(!applyOpen)} className="min-h-12 whitespace-nowrap rounded-lg bg-green-500 px-5 py-2.5 font-black text-slate-950 transition active:scale-95 hover:bg-green-400 max-sm:px-2 max-sm:text-[11px]">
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
                  <div className="flex size-[22px] min-w-[22px] shrink-0 items-center justify-center">
                    <Image src={broker.logo} alt={broker.name} width={22} height={22} className="size-[22px] object-contain" />
                  </div>
                  {broker.name}
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="relative">
          <button
            onClick={() => setContactOpen(!contactOpen)}
            aria-label={contactOpen ? "Close account and contact menu" : "Open account and contact menu"}
            aria-expanded={contactOpen}
            className="flex min-h-12 min-w-12 items-center justify-center rounded-full border border-slate-700 p-2 transition active:scale-95 hover:border-green-400"
          >
            👤
          </button>
          {contactOpen && (
            <div className="absolute right-0 top-full mt-2 w-64 rounded-xl border border-slate-700 bg-slate-900 p-3 shadow-2xl">
              <div className="border-b border-slate-800 py-3">
                <p className="px-3 pb-2 text-xs font-black uppercase text-slate-500">Contact Us</p>
                <a href={profileContactLinks.email.href} className="block rounded-lg px-3 py-2 font-bold text-white transition hover:bg-slate-800">
                  📧 {profileContactLinks.email.label}
                  <span className="block text-sm font-normal text-slate-400">{profileContactLinks.email.value}</span>
                </a>
              </div>
              <div className="border-b border-slate-800 py-3">
                {[['/about-us', 'About Us'], ['/our-team', 'Our Team'], ['/advertisement', 'Advertisement']].map(([href, label]) => (
                  <Link key={href} href={href} onClick={() => setContactOpen(false)} className="block rounded-lg px-3 py-2 font-bold text-white transition hover:bg-slate-800">{label}</Link>
                ))}
              </div>
              <div className="pt-3">
                {[['/privacy-policy', 'Privacy Policy'], ['/terms', 'Terms & Conditions'], ['/disclaimer', 'Disclaimer'], ['/risk-disclosure', 'Risk Disclosure']].map(([href, label]) => (
                  <Link key={href} href={href} onClick={() => setContactOpen(false)} className="block rounded-lg px-3 py-2 font-bold text-slate-400 transition hover:bg-slate-800">{label}</Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {menuOpen && (
        <div className="mobile-drawer mobile-safe-area border-t border-slate-800 bg-slate-950 px-5 py-5 max-lg:fixed max-lg:inset-x-0 max-lg:top-[73px] max-lg:z-50 max-lg:h-[calc(100dvh-73px)] max-lg:overflow-y-auto lg:static">
          <div className="mb-4 md:hidden">
            <div className="relative">
              <input
                autoFocus
                type="search"
                inputMode="search"
                enterKeyHint="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search IPO..."
                aria-label="Search IPOs"
                className="min-h-12 w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 pr-12 text-base outline-none transition focus:border-green-400 focus:ring-2 focus:ring-green-400/30"
              />
              {search && (
                <button type="button" aria-label="Clear IPO search" onClick={() => setSearch("")} className="absolute right-0 top-0 flex h-12 w-12 items-center justify-center text-xl text-slate-400">×</button>
              )}
            </div>
            {matchingIPOs.length > 0 && (
              <div className="mt-2 overflow-hidden rounded-xl border border-slate-700 bg-slate-900" aria-label="IPO search suggestions">
                {matchingIPOs.slice(0, 5).map((ipo) => (
                  <button key={ipo.name} type="button" onClick={() => openSearchResult(ipo)} className="flex min-h-12 w-full items-center px-4 text-left text-sm font-bold hover:bg-slate-800">{ipo.name}</button>
                ))}
              </div>
            )}
          </div>
          <nav aria-label="Mobile navigation" className="font-bold text-white lg:hidden">
            <div className="flex flex-col gap-1">
              {primaryNavigation.map((item) => (
                <Link key={item.href} href={item.href} onClick={() => setMenuOpen(false)} className={`flex items-center rounded-lg px-3 py-2 transition hover:bg-slate-900 ${"accent" in item && item.accent === "yellow" ? "text-yellow-400 hover:text-yellow-300" : "hover:text-green-400"}`}>
                  {item.href === "/mainboard-ipo" ? <>Mainboard <span className="ml-1 text-sky-400">IPO</span></> : item.label}
                </Link>
              ))}
            </div>
            <div className="mt-3 border-t border-slate-800 pt-3">
              {hamburgerNavigation.filter((item) => !primaryNavigation.some((primary) => primary.href === item.href)).map((item) => (
                <Link key={item.href} href={item.href} onClick={() => setMenuOpen(false)} className="flex items-center gap-2 rounded-lg px-3 py-2 transition hover:bg-slate-900 hover:text-green-400"><span aria-hidden="true">{item.icon}</span>{item.label}</Link>
              ))}
            </div>
            <div className="mt-3 border-t border-slate-800 pt-3">
              <button type="button" onClick={toggleTheme} className="flex w-full items-center justify-between rounded-lg px-3 py-2 transition hover:bg-slate-900">
                <span>{darkMode ? "🌙 Dark Mode" : "☀️ Light Mode"}</span><span className="text-sm text-slate-400">{darkMode ? "ON" : "OFF"}</span>
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

function HomepageFooter() {
  const footerSocials = [
    { name: "Instagram", href: socialLinks.instagram, Icon: FaInstagram, className: "cursor-pointer transition hover:scale-110" },
    { name: "YouTube", href: socialLinks.youtube, Icon: FaYoutube, className: "cursor-pointer text-red-600 transition hover:scale-110" },
    { name: "WhatsApp", href: socialLinks.whatsapp, Icon: FaWhatsapp, className: "cursor-pointer text-green-500 transition hover:scale-110" },
    { name: "Telegram", href: socialLinks.telegram, Icon: FaTelegramPlane, className: "cursor-pointer text-sky-400 transition hover:scale-110" },
    { name: "X", href: socialLinks.x, Icon: FaXTwitter, className: "cursor-pointer transition hover:scale-110" },
    { name: "LinkedIn", href: socialLinks.LinkedIn, Icon: FaLinkedin, className: "cursor-pointer transition hover:scale-110" },
  ];

  return (
    <footer className="border-t border-slate-800 bg-slate-950">
      <div className="mx-auto max-w-[1500px] px-5 py-12 max-sm:px-4 max-sm:py-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div>
            <h2 className="text-3xl font-black"><span className="text-green-400">IPO</span>Web.in</h2>
            <p className="mt-4 leading-7 text-slate-400">
              IPOWEB Market Intelligence is an independent IPO information platform providing IPO data, subscription updates, GMP tracking and research-based insights.
            </p>
          </div>

          <div>
            <h3 className="mb-5 text-lg font-black">Quick Links</h3>
            <div className="space-y-3 text-slate-400">
              <Link href="/">Home</Link><br />
              <Link href="/ipo-gmp">IPO GMP</Link><br />
              <Link href="/mainboard-ipo">Mainboard IPO</Link><br />
              <Link href="/sme-ipo">SME IPO</Link><br />
              <Link href="/ipo-news">IPO News</Link>
            </div>
          </div>

          <div>
            <h3 className="mb-5 text-lg font-black">COMPANY</h3>
            <div className="space-y-3 text-slate-400">
              <Link href="/about-us">About Us</Link><br />
              <Link href="/our-team">Our Team</Link><br />
              <Link href="/advertisement">Advertisement</Link><br />
              <Link href="/privacy-policy">Privacy Policy</Link><br />
              <Link href="/terms">Terms &amp; Conditions</Link><br />
              <Link href="/disclaimer">Disclaimer</Link><br />
              <Link href="/risk-disclosure">Risk Disclosure</Link>
            </div>
          </div>

          <div>
            <h3 className="mb-5 text-lg font-black">Follow Us</h3>
            <p className="mb-4 text-slate-400">{profileContactLinks.email.value}</p>
            <div className="flex gap-5 text-3xl">
              {footerSocials.map(({ name, href, Icon, className }) =>
                href ? (
                  <a key={name} href={href} target="_blank" rel="noopener noreferrer" aria-label={name}>
                    <Icon className={className} />
                  </a>
                ) : (
                  <span key={name} aria-disabled="true" aria-label={name}>
                    <Icon className={className} />
                  </span>
                ),
              )}
            </div>
          </div>
        </div>

        <section className="mt-12 border-y border-slate-800 bg-slate-900 px-6 py-6 text-center text-xs text-slate-300 max-sm:px-4">
          <p className="mx-auto max-w-5xl leading-6">
            Disclaimer: IPOWeb.in is an independent IPO information and market research platform created to help users understand IPOs and related market information more easily. The information provided on this website is for educational and informational purposes and is not intended to be personalized investment advice. We are not a SEBI-registered Investment Adviser. The information presented on IPOWeb.in is compiled from various publicly available sources. While we make reasonable efforts to keep the information accurate and updated, we do not independently guarantee or claim the accuracy or completeness of every fact, figure, or data point presented on the platform. IPO data, GMP, subscription figures, valuations and estimated listing gains may change from time to time. Market investments are subject to risk, and past performance or estimates do not guarantee future results.
          </p>
        </section>

        <div className="pt-6 text-center text-sm text-slate-500">
          © 2026 IPOWeb.in • All Rights Reserved.
        </div>
      </div>
    </footer>
  );
}

function isMainboard(type: string) {
  return type.trim().toUpperCase() === "MAINBOARD";
}

function typeColor(type: string) {
  return isMainboard(type)
    ? "border-sky-500/30 bg-sky-500/15 text-sky-400"
    : "border-yellow-500/30 bg-yellow-500/15 text-yellow-300";
}

function sentimentColor(sentiment: string) {
  const value = sentiment.trim().toUpperCase();
  if (value === "POSITIVE" || value === "BULLISH") return "bg-green-400";
  if (value === "NEGATIVE" || value === "BEARISH") return "bg-red-500";
  return "bg-yellow-400";
}

function statusColor(status: string) {
  const value = status.trim().toUpperCase();
  if (value === "OPEN") return "border-green-500/30 bg-green-500/15 text-green-400";
  if (value === "CLOSED") return "border-red-500/30 bg-red-500/15 text-red-400";
  if (value === "LISTED") return "border-blue-500/30 bg-blue-500/15 text-blue-300";
  return "border-yellow-500/30 bg-yellow-500/15 text-yellow-300";
}

function getLatestGMPUpdate(ipos: IPO[]) {
  const manualUpdates = ipos
    .map((ipo) => ipo.lastUpdated?.trim())
    .filter((value): value is string => Boolean(value));
  const latest = manualUpdates
    .map((value) => ({ value, timestamp: Date.parse(value) }))
    .filter((item) => Number.isFinite(item.timestamp))
    .sort((a, b) => b.timestamp - a.timestamp)[0];
  const manualValue = latest?.value || manualUpdates[0];

  return manualValue ? formatManualGMPUpdate(manualValue) : "Not available";
}

function formatManualGMPUpdate(value: string) {
  const cleanedValue = value.replace(/\s*\r?\n+\s*/g, " ").trim();
  const alreadyFormatted = cleanedValue.match(/^(\d{1,2})\s+([A-Za-z]{3}),?\s+(\d{1,2})(?::00)?\s*([AP]M)$/i);

  if (alreadyFormatted) {
    const [, day, month, hour, period] = alreadyFormatted;
    return `${day.padStart(2, "0")} ${month[0].toUpperCase()}${month.slice(1).toLowerCase()}, ${Number(hour)} ${period.toUpperCase()}`;
  }

  const timestamp = Date.parse(cleanedValue);
  if (!Number.isFinite(timestamp)) return cleanedValue;

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "numeric",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(new Date(timestamp)).replace(/,\s*(\d{1,2}):00\s*([ap]m)$/i, ", $1 $2").toUpperCase().replace(/^([0-9]{2}) ([A-Z]{3})/, (_, day, month) => `${day} ${month[0]}${month.slice(1).toLowerCase()}`);
}
