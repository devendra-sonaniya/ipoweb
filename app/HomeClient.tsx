"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  FaTelegramPlane,
  FaInstagram,
  FaYoutube,
  FaWhatsapp,
} from "react-icons/fa";
import { FaXTwitter, FaLinkedin } from "react-icons/fa6";
import {
  MdAnalytics,
  MdCheckCircle,
  MdEvent,
  MdLock,
  MdLockOpen,
} from "react-icons/md";
import { brokerLinks } from "@/lib/brokerLinks";
import type { HomepageIPO as IPO } from "@/lib/homepageIPOView";
import { profileContactLinks } from "@/lib/profileContactLinks";
import { formatIPODate } from "@/lib/formatIPODate";
import { socialLinks } from "@/lib/socialLinks";
import {
  getHomeTableCTAState,
  getIPOStatus,
  parseIPODate,
} from "@/lib/allotmentButtonState";
import { HomepageFAQ } from "./components/IPOFAQ";
import { SuggestionBox } from "./components/SuggestionBox";
import { useHeaderMenus } from "./components/useHeaderMenus";

const primaryNavigation = [
  { href: "/", label: "Home" },
  { href: "/upcoming-ipo", label: "IPO" },
  { href: "/ipo-gmp", label: "IPO GMP" },
  { href: "/mainboard-ipo", label: "Mainboard" },
  { href: "/sme-ipo", label: "SME IPO" },
  { href: "/market-news", label: "Market News" },
];

const hamburgerNavigation = [
  { href: "/current-ipo", label: "Current IPOs", icon: "🟢" },
  { href: "/ipo-subscription", label: "IPO Subscription", icon: "📊" },
  { href: "/ipo-listing", label: "Listed IPOs", icon: "📈" },
  { href: "/ipo-calendar", label: "IPO Calendar", icon: "📅" },
  { href: "/ipo-faq", label: "FAQs", icon: "❓" },
  { href: "/ipo-allotment-status", label: "Allotment Status", icon: "✅", accent: "yellow" },
];

const DEFAULT_IPO_DISPLAY_LIMIT = 15;
type IPOTypeFilter = "ALL" | "MAINBOARD" | "SME";
type IPOStageFilter = "UPCOMING" | "OPEN" | "CLOSED" | "CLOSE_TODAY" | "LISTED";
type IPOView = "grid" | "table";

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

function badgeColor(value: string) {
  const text = value.toUpperCase();

  if (text === "MAINBOARD") {
    return "bg-sky-500/15 text-sky-400 border-sky-500/30";
  }
  if (text === "MAINBOARD") {
    return "bg-sky-500/15 text-sky-400 border-sky-500/30";
  }

  if (
    text === "POSITIVE" ||
    text === "OPEN"
  ) {
    return "bg-green-500/15 text-green-400 border-green-500/30";
  }

  if (
    text === "NEGATIVE" ||
    text === "CLOSED"
  ) {
    return "bg-red-500/15 text-red-400 border-red-500/30";
  }

  if (text === "LISTED") {
    return "bg-blue-500/15 text-blue-300 border-blue-500/30";
  }

  return "bg-yellow-500/15 text-yellow-300 border-yellow-500/30";
}

function mobileSentimentColor(value: string) {
  const sentiment = value.toUpperCase();

  if (sentiment === "BULLISH" || sentiment === "POSITIVE") {
    return "bg-green-500/15 text-green-400 border-green-500/30";
  }

  if (sentiment === "BEARISH" || sentiment === "NEGATIVE") {
    return "bg-red-500/15 text-red-400 border-red-500/30";
  }

  return "bg-yellow-500/15 text-yellow-300 border-yellow-500/30";
}

function MobileIPOCTA({ ipo, today }: { ipo: IPO; today: Date }) {
  const state = getHomeTableCTAState(ipo, today);
  const baseClass =
    "inline-flex min-h-0 w-fit items-center rounded-md px-2.5 py-1.5 text-[11px] font-black leading-none";

  if (state.kind === "apply" && state.url) {
    return (
      <a
        href={state.url}
        target="_blank"
        rel="noopener noreferrer"
        className={`${baseClass} bg-green-500 text-slate-950`}
      >
        Apply IPO
      </a>
    );
  }

  if (state.kind === "apply") {
    return <span className={`${baseClass} bg-green-500/60 text-slate-950`}>Apply IPO</span>;
  }

  if (state.kind === "apply-soon") {
    return <span className={`${baseClass} bg-green-500/60 text-slate-950`}>Apply Soon</span>;
  }

  if (state.kind === "status" && state.url) {
    return (
      <a
        href={state.url}
        target="_blank"
        rel="noopener noreferrer"
        className={`${baseClass} bg-green-500 text-slate-950`}
      >
        Allotment Status
      </a>
    );
  }

  if (state.kind === "status") {
    return <span className={`${baseClass} bg-green-500/60 text-slate-950`}>Allotment Status</span>;
  }

  if (state.kind === "soon") {
    return <span className={`${baseClass} bg-yellow-400 text-black`}>Allotment Soon</span>;
  }

  const displayStatus = getIPOStatus(ipo, today);
  return (
    <span className={`${baseClass} border ${badgeColor(displayStatus)}`}>
      {displayStatus}
    </span>
  );
}

const homeWebPageSchema = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": "https://ipoweb.in/#webpage",
  url: "https://ipoweb.in/",
  name: "IPOWEB – IPO GMP, Upcoming IPOs, Mainboard IPO, SME IPO & IPO Calendar",
  description:
    "Track IPO GMP, Upcoming IPOs, Mainboard IPOs, SME IPOs, IPO Calendar, Subscription Data, Allotment Status, Financial Analysis and IPO Market Intelligence on IPOWEB.",
  isPartOf: {
    "@id": "https://ipoweb.in/#website",
  },
  inLanguage: "en-IN",
};

export type HomeSlots = {
  /** Market indices + today's listings (directly below the header). */
  belowHeader?: ReactNode;
  /** Breaking news + View All Market News. */
  beforeTable?: ReactNode;
  /** IPO GMP + quick links, beside the IPO table on desktop. */
  sidebar?: ReactNode;
  /** Latest IPO News & Updates. */
  afterTable?: ReactNode;
  /** IPOWEB Stories button, in the header immediately to the right of the Contact icon. */
  headerStories?: ReactNode;
};

export default function HomeClient({ ipos, loadError, calendarDate, slots }: {
  ipos: IPO[];
  loadError: string | null;
  calendarDate: string;
  slots?: HomeSlots;
}) {
  const today = useMemo(() => new Date(`${calendarDate}T00:00:00`), [calendarDate]);
  // Header dropdowns: one open at a time; outside press / Escape closes (see useHeaderMenus).
  const { openMenu, toggleMenu, closeMenus, navTriggerRef, navDrawerRef, moreRef, applyRef, contactRef } = useHeaderMenus();
  const menuOpen = openMenu === "nav";
  const moreOpen = openMenu === "more";
  const contactOpen = openMenu === "contact";
  const applyOpen = openMenu === "apply";
  const [typeFilter, setTypeFilter] = useState<IPOTypeFilter>("ALL");
  const [stageFilter, setStageFilter] = useState<IPOStageFilter | null>(null);
  const [ipoView, setIPOView] = useState<IPOView>("table");
  const [showAllIPOs, setShowAllIPOs] = useState(false);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const [search,setSearch]=useState("");
  const darkMode = useSyncExternalStore(
    subscribeToTheme,
    getCurrentTheme,
    getServerTheme,
  );

  const toggleTheme = () => {
    const nextDarkMode = !darkMode;
    document.documentElement.classList.toggle("dark", nextDarkMode);
    document.documentElement.dataset.theme = nextDarkMode ? "dark" : "light";
    localStorage.setItem("ipoweb-theme", nextDarkMode ? "dark" : "light");
    window.dispatchEvent(new Event("ipoweb-theme-change"));
  };

  useEffect(() => {
    if (!menuOpen || window.innerWidth >= 1024) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  useEffect(() => {
    const table = tableScrollRef.current;
    if (!table) return;

    const savedPosition = sessionStorage.getItem("home-ipo-table-scroll");
    if (savedPosition) table.scrollLeft = Number(savedPosition);
  }, [ipoView]);

  const matchingIPOs=useMemo(()=>{

    const key=search.trim().toLowerCase();

    return ipos.filter((ipo)=>

      ipo.name.toLowerCase().includes(key)||
      ipo.type.toLowerCase().includes(key)||
      ipo.status.toLowerCase().includes(key)||
      ipo.gmp.toLowerCase().includes(key)||
      ipo.subscription.toLowerCase().includes(key)

    );

  },[ipos,search]);

  const filteredIPOs = useMemo(() => {
    return matchingIPOs.filter((ipo) => {
      const normalizedType = ipo.type.trim().toUpperCase();
      const matchesType = typeFilter === "ALL"
        || (typeFilter === "MAINBOARD" && normalizedType === "MAINBOARD")
        || (typeFilter === "SME" && normalizedType.includes("SME"));
      if (!matchesType || !stageFilter) return matchesType;

      if (stageFilter === "CLOSE_TODAY") {
        const closeDate = parseIPODate(ipo.closeDate);
        return closeDate?.getTime() === today.getTime();
      }

      return getIPOStatus(ipo, today) === stageFilter;
    });
  }, [matchingIPOs, stageFilter, typeFilter, today]);

  const displayedIPOs = useMemo(
    () => ipoView === "table" && !showAllIPOs
      ? filteredIPOs.slice(0, DEFAULT_IPO_DISPLAY_LIMIT)
      : filteredIPOs,
    [filteredIPOs, ipoView, showAllIPOs]
  );
return (
  <main className="min-h-screen bg-slate-950 text-white">
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(homeWebPageSchema).replace(/</g, "\\u003c"),
      }}
    />

    {/* HEADER */}
<header className="ipoweb-navy sticky top-0 z-50 border-b border-white/10 bg-[#0b1736]/95 backdrop-blur">

  <div className="mobile-safe-area mx-auto flex max-w-[1500px] items-center justify-between gap-5 px-5 py-3 max-lg:justify-start max-lg:gap-2 max-lg:py-3 max-sm:gap-1.5 max-sm:py-2">

    <div ref={navTriggerRef} className="relative lg:hidden">

  <button
    type="button"
    onClick={()=>toggleMenu("nav")}
    aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
    aria-expanded={menuOpen}
    className="flex min-h-12 min-w-12 items-center justify-center rounded-lg p-2 text-2xl transition active:scale-95 hover:bg-slate-800 max-sm:!min-h-10 max-sm:min-w-10"
  >
    ☰
  </button>

  {menuOpen && (
    <div className="absolute left-0 top-full mt-2 w-64 rounded-xl border border-slate-700 bg-slate-900 p-2 shadow-2xl max-lg:hidden">

      {hamburgerNavigation.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          onClick={()=>closeMenus()}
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
        <button
          onClick={toggleTheme}
          className="flex w-full items-center justify-between rounded-lg px-3 py-3 font-bold text-white transition hover:bg-slate-800"
        >
          <span>{darkMode ? "🌙 Dark Mode" : "☀️ Light Mode"}</span>
          <span className="text-sm text-slate-400">
            {darkMode ? "ON" : "OFF"}
          </span>
        </button>
      </div>

    </div>
  )}

</div>

    <Link
      href="/"
      className="shrink-0 whitespace-nowrap text-3xl font-black tracking-tight max-md:text-2xl max-sm:text-lg"
    >
      <span className="text-green-400">IPO</span>Web.in
    </Link>

    <div className="hidden flex-1 md:block xl:min-w-64 2xl:min-w-72">

      <input
        value={search}
        onChange={(e)=>setSearch(e.target.value)}
        placeholder="Search IPO..."
        className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 outline-none transition focus:border-green-400"
      />

    </div>

    <nav className="hidden items-center gap-2 text-sm font-bold text-white lg:flex xl:gap-3">

      {primaryNavigation.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={
            "accent" in item && item.accent === "yellow"
              ? "text-yellow-400 hover:text-yellow-300"
              : "hover:text-green-400"
          }
        >
          {item.label}
        </Link>
      ))}

      <div ref={moreRef} className="relative">
        <button
          type="button"
          onClick={() => toggleMenu("more")}
          aria-expanded={moreOpen}
          aria-haspopup="true"
          className="hover:text-green-400"
        >
          More <span aria-hidden="true">▾</span>
        </button>
        {moreOpen && (
          <div className="absolute right-0 top-full z-50 mt-3 w-60 rounded-xl border border-slate-700 bg-slate-900 p-2 shadow-2xl">
            {hamburgerNavigation.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => closeMenus()}
                className={`block rounded-lg px-3 py-2.5 font-bold transition hover:bg-slate-800 ${"accent" in item && item.accent === "yellow" ? "text-yellow-400" : "text-white"}`}
              >
                <span aria-hidden="true">{item.icon}</span> {item.label}
              </Link>
            ))}
            <button
              type="button"
              onClick={() => { toggleTheme(); closeMenus(); }}
              className="mt-1 flex w-full items-center justify-between rounded-lg border-t border-slate-800 px-3 py-2.5 font-bold text-white transition hover:bg-slate-800"
            >
              <span>{darkMode ? "🌙 Dark Mode" : "☀️ Light Mode"}</span>
              <span className="text-xs text-slate-400">{darkMode ? "ON" : "OFF"}</span>
            </button>
          </div>
        )}
      </div>

    </nav>

    <div ref={applyRef} className="relative max-lg:ml-auto">

  <button
    type="button"
    onClick={()=>toggleMenu("apply")}
    aria-expanded={applyOpen}
    aria-haspopup="true"
    className="min-h-12 whitespace-nowrap rounded-lg bg-green-500 px-5 py-2.5 font-black text-slate-950 transition active:scale-95 hover:bg-green-400 max-sm:!min-h-9 max-sm:px-2 max-sm:py-1.5 max-sm:text-[11px]"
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
          onClick={broker.url ? closeMenus : (event) => event.preventDefault()}
          className="flex items-center gap-3 rounded-lg px-3 py-3 font-bold text-white transition hover:bg-slate-800"
        >
          <div
            style={{
              width: 22,
              height: 22,
              minWidth: 22,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <Image
              src={broker.logo}
              alt={broker.name}
              width={22}
              height={22}
              style={{
                display: "block",
                width: 22,
                height: 22,
                objectFit: "contain",
              }}
            />
          </div>
          {broker.name}
        </a>
      ))}

    </div>
  )}

</div>

    <div ref={contactRef} className="relative">

  <button
    type="button"
    onClick={()=>toggleMenu("contact")}
    aria-label={contactOpen ? "Close account and contact menu" : "Open account and contact menu"}
    aria-expanded={contactOpen}
      className="flex min-h-12 min-w-12 items-center justify-center rounded-full border border-slate-700 p-2 transition active:scale-95 hover:border-green-400 max-sm:!min-h-10 max-sm:min-w-10"
  >
    👤
  </button>

  {contactOpen && (
    <div className="absolute right-0 top-full mt-2 w-64 rounded-xl border border-slate-700 bg-slate-900 p-3 shadow-2xl">

      {/* CONTACT / SUPPORT */}
      <div className="border-b border-slate-800 py-3">
        <p className="px-3 pb-2 text-xs font-black uppercase text-slate-500">
          Contact Us
        </p>

        <a
          href={profileContactLinks.email.href}
          className="block rounded-lg px-3 py-2 font-bold text-white transition hover:bg-slate-800"
        >
          📧 {profileContactLinks.email.label}
          <span className="block text-sm font-normal text-slate-400">
            {profileContactLinks.email.value}
          </span>
        </a>
      </div>

      {/* COMPANY LINKS */}
      <div className="border-b border-slate-800 py-3">
        <Link
          href="/about-us"
          onClick={()=>closeMenus()}
          className="block rounded-lg px-3 py-2 font-bold text-white transition hover:bg-slate-800"
        >
          About Us
        </Link>
        <Link
          href="/our-team"
          onClick={()=>closeMenus()}
          className="block rounded-lg px-3 py-2 font-bold text-white transition hover:bg-slate-800"
        >
          Our Team
        </Link>
        <Link
          href="/advertisement"
          onClick={()=>closeMenus()}
          className="block rounded-lg px-3 py-2 font-bold text-white transition hover:bg-slate-800"
        >
          Advertisement
        </Link>
      </div>

      {/* LEGAL */}
      <div className="pt-3">
        <Link
          href="/privacy-policy"
          onClick={()=>closeMenus()}
          className="block rounded-lg px-3 py-2 font-bold text-slate-400 transition hover:bg-slate-800"
        >
          Privacy Policy
        </Link>
        <Link
          href="/terms"
          onClick={()=>closeMenus()}
          className="block rounded-lg px-3 py-2 font-bold text-slate-400 transition hover:bg-slate-800"
        >
          Terms & Conditions
        </Link>
        <Link
          href="/disclaimer"
          onClick={()=>closeMenus()}
          className="block rounded-lg px-3 py-2 font-bold text-slate-400 transition hover:bg-slate-800"
        >
          Disclaimer
        </Link>
        <Link
          href="/risk-disclosure"
          onClick={()=>closeMenus()}
          className="block rounded-lg px-3 py-2 font-bold text-slate-400 transition hover:bg-slate-800"
        >
          Risk Disclosure
        </Link>
      </div>

    </div>
  )}

</div>

    {slots?.headerStories}

  </div>

  {/* MOBILE/EXTRA MENU */}
  {menuOpen && (
    <div ref={navDrawerRef} className="mobile-drawer mobile-safe-area border-t border-slate-800 bg-slate-950 px-5 py-5 max-lg:fixed max-lg:inset-x-0 max-lg:top-[73px] max-lg:z-50 max-lg:h-[calc(100dvh-73px)] max-lg:overflow-y-auto max-sm:top-[57px] max-sm:h-[calc(100dvh-57px)] lg:static">

      <div className="mb-4 md:hidden">
        <div className="relative">
          <input
            autoFocus
            type="search"
            inputMode="search"
            enterKeyHint="search"
            value={search}
            onChange={(e)=>setSearch(e.target.value)}
            placeholder="Search IPO..."
            aria-label="Search IPOs"
            className="min-h-12 w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 pr-12 text-base outline-none transition focus:border-green-400 focus:ring-2 focus:ring-green-400/30"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear IPO search"
              onClick={() => setSearch("")}
              className="absolute right-0 top-0 flex h-12 w-12 items-center justify-center text-xl text-slate-400"
            >
              ×
            </button>
          )}
        </div>
        {search && matchingIPOs.length > 0 && (
          <div className="mt-2 overflow-hidden rounded-xl border border-slate-700 bg-slate-900" aria-label="IPO search suggestions">
            {matchingIPOs.slice(0, 5).map((ipo) => (
              <button
                key={ipo.name}
                type="button"
                onClick={() => {
                  setSearch(ipo.name);
                  closeMenus();
                }}
                className="flex min-h-12 w-full items-center px-4 text-left text-sm font-bold hover:bg-slate-800"
              >
                {ipo.name}
              </button>
            ))}
          </div>
        )}
      </div>

      <nav aria-label="Mobile navigation" className="font-bold text-white lg:hidden">
        <div className="flex flex-col gap-1">
          {primaryNavigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={()=>closeMenus()}
              className={`flex items-center rounded-lg px-3 py-2 transition hover:bg-slate-900 ${
                "accent" in item && item.accent === "yellow"
                  ? "text-yellow-400 hover:text-yellow-300"
                  : "hover:text-green-400"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </div>

        <div className="mt-3 border-t border-slate-800 pt-3">
          {hamburgerNavigation
            .filter((item) => !primaryNavigation.some((primary) => primary.href === item.href))
            .map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={()=>closeMenus()}
                className="flex items-center gap-2 rounded-lg px-3 py-2 transition hover:bg-slate-900 hover:text-green-400"
              >
                <span aria-hidden="true">{item.icon}</span>
                {item.label}
              </Link>
            ))}
        </div>

        <div className="mt-3 border-t border-slate-800 pt-3">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex w-full items-center justify-between rounded-lg px-3 py-2 transition hover:bg-slate-900"
          >
            <span>{darkMode ? "🌙 Dark Mode" : "☀️ Light Mode"}</span>
            <span className="text-sm text-slate-400">{darkMode ? "ON" : "OFF"}</span>
          </button>
        </div>

      </nav>

    </div>
  )}

</header>

    {/* PAGE TITLE (compact) — first section on the page */}
    <div className="mx-auto max-w-[1500px] px-5 pb-4 pt-5 max-md:px-3 max-md:pt-4">
      <h1 className="text-2xl font-black uppercase tracking-tight max-sm:text-xl">
        <span className="text-green-400">IPOWEB</span> Market Intelligence
      </h1>
      <p className="mt-1 text-sm text-slate-400">
        Compare every IPO in one professional table. Click any row to open complete IPO Dashboard.
      </p>
    </div>

    {/* Market indices (and today's listings) directly below the title */}
    {slots?.belowHeader}

    {slots?.beforeTable}

    {/* TABLE */}

    <section aria-labelledby="ipo-table-heading" className="mx-auto max-w-[1500px] px-5 py-6 max-md:px-3 max-md:py-5">
      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(280px,25%)] xl:items-start xl:gap-6">
      <div className="min-w-0">
      <h2 id="ipo-table-heading" className="mb-3 flex items-center gap-2 text-lg font-black uppercase tracking-wide sm:text-xl">
        <span className="h-5 w-1 rounded-full bg-green-500" aria-hidden="true" />Upcoming IPOs
      </h2>

      {!loadError && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="contents">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter IPOs by type">
              {(["ALL", "MAINBOARD", "SME"] as IPOTypeFilter[]).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  aria-pressed={typeFilter === filter}
                  onClick={() => {
                    setTypeFilter(filter);
                    setShowAllIPOs(false);
                  }}
                  className={`rounded-lg border px-4 py-2 text-xs font-black transition max-sm:!min-h-0 max-sm:py-1.5 ${
                    typeFilter === filter
                      ? filter === "MAINBOARD"
                        ? "border-sky-500/40 bg-sky-500/20 text-sky-400"
                        : filter === "SME"
                          ? "border-yellow-500/40 bg-yellow-500/20 text-yellow-300"
                          : "border-green-500 bg-green-500 text-slate-950"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
                  }`}
                >
                  {filter === "ALL" ? "All" : filter === "MAINBOARD" ? "Mainboard" : "SME"}
                </button>
              ))}
            </div>

            <div className="order-last ml-auto flex gap-2" role="group" aria-label="Choose IPO view">
              {(["grid", "table"] as IPOView[]).map((view) => (
                <button
                  key={view}
                  type="button"
                  aria-pressed={ipoView === view}
                  onClick={() => {
                    setIPOView(view);
                    setShowAllIPOs(false);
                  }}
                  className={`rounded-lg border px-4 py-2 text-xs font-black transition max-sm:!min-h-0 max-sm:py-1.5 ${
                    ipoView === view
                      ? "border-green-500 bg-green-500 text-slate-950"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
                  }`}
                >
                  {view === "grid" ? "Grid" : "Table"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter IPOs by status">
            {([
              ["UPCOMING", "Upcoming"],
              ["OPEN", "Open"],
              ["CLOSED", "Closed"],
              ["CLOSE_TODAY", "Close Today"],
              ["LISTED", "Listed"],
            ] as const).map(([filter, label]) => (
              <button
                key={filter}
                type="button"
                aria-pressed={stageFilter === filter}
                onClick={() => {
                  setStageFilter((current) => current === filter ? null : filter);
                  setShowAllIPOs(false);
                }}
                className={`rounded-lg border px-4 py-2 text-xs font-black transition max-sm:!min-h-0 max-sm:py-1.5 ${
                  stageFilter === filter
                    ? `border ${badgeColor(filter === "CLOSE_TODAY" ? "CLOSED" : filter)}`
                    : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {loadError ? (

        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-10 text-center text-red-200">
          {loadError}
        </div>

      ) : displayedIPOs.length === 0 ? (

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-10 text-center text-slate-400">
          {ipos.length === 0 ? "No IPOs are available right now." : "No IPOs match the selected filters."}
        </div>

      ) : (

        <>
          {ipoView === "grid" ? <div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {displayedIPOs.map((ipo) => {
              const calculatedStatus = getIPOStatus(ipo, today);
              const mobileStage = calculatedStatus === "CLOSED"
                ? "Close"
                : calculatedStatus.charAt(0) + calculatedStatus.slice(1).toLowerCase();
              const timelineItems = [
                { label: "Upcoming", date: ipo.openDate, icon: MdEvent },
                { label: "Open", date: ipo.openDate, icon: MdLockOpen },
                { label: "Close", date: ipo.closeDate, icon: MdLock },
                { label: "Listed", date: ipo.listingDate, icon: MdCheckCircle },
              ];

              return (
                <article
                  key={ipo.name}
                  data-mobile-ipo-card
                  className="min-w-0 rounded-xl border border-green-500/50 bg-slate-900 p-4 transition duration-200 ease-out [@media(hover:hover)]:hover:-translate-y-1 [@media(hover:hover)]:hover:border-green-400 [@media(hover:hover)]:hover:shadow-[0_10px_30px_rgba(34,197,94,0.2)] motion-reduce:transform-none"
                >
                <div className="flex min-w-0 items-start gap-2.5">
                  <Link
                    href={`/ipo/${ipo.slug || createSlug(ipo.name)}`}
                    className="min-w-0 flex-1 break-words text-base font-black leading-snug text-white"
                  >
                    {ipo.name}
                  </Link>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-1 text-[10px] font-black ${badgeColor(ipo.type)}`}
                  >
                    {ipo.type}
                  </span>
                </div>

                <div className="mt-2.5">
                  <MobileIPOCTA ipo={ipo} today={today} />
                </div>

                <div className="mt-3 grid min-w-0 grid-cols-4 gap-1 border-y border-slate-800 py-3 text-center">
                  {timelineItems.map(({ label, date, icon: Icon }) => {
                    const isCurrent = label === mobileStage;
                    const currentStatusColor =
                      label === "Upcoming"
                        ? "text-yellow-400"
                        : label === "Open"
                          ? "text-green-400"
                          : label === "Close"
                            ? "text-red-400"
                            : "text-blue-400";

                    return (
                      <div key={label} className="min-w-0 px-0.5">
                        <Icon
                          aria-hidden="true"
                          className={`mx-auto size-4 ${isCurrent ? currentStatusColor : "text-slate-500"}`}
                        />
                        <p className={`mt-1 text-[9px] font-black uppercase leading-tight ${isCurrent ? currentStatusColor : "text-slate-400"}`}>
                          {label}
                        </p>
                        <p className="mt-1 break-words text-[9px] font-semibold leading-tight text-slate-300">
                          {formatIPODate(date, "--")}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 grid min-w-0 grid-cols-2 gap-2 rounded-lg bg-slate-950/70 p-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Price Band</p>
                    <p className="mt-1 break-words text-sm font-bold text-white">{ipo.priceBand || "--"}</p>
                  </div>
                  <div className="min-w-0 text-right">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Est. Gain</p>
                    <p className="mt-1 break-words text-xl font-black text-green-400">{ipo.listingGain || "--"}</p>
                  </div>
                  <div className="min-w-0 border-t border-slate-800 pt-2">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">GMP</p>
                    <p className="mt-1 break-words text-sm font-black text-green-400">{ipo.gmp || "--"}</p>
                  </div>
                  <div className="min-w-0 border-t border-slate-800 pt-2 text-right">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Subscription</p>
                    <p className="mt-1 break-words text-sm font-bold text-white">{ipo.subscription || "--"}</p>
                  </div>
                </div>

                <div className="mt-3 grid min-w-0 grid-cols-3 divide-x divide-slate-800 border-t border-slate-800 pt-3 text-center">
                  {[
                    ["Open", ipo.openDate],
                    ["Close", ipo.closeDate],
                    ["Listing", ipo.listingDate],
                  ].map(([label, value]) => (
                    <div key={label} className="min-w-0 px-1.5 first:pl-0 last:pr-0">
                      <p className="text-[9px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
                      <p className="mt-1 break-words text-[11px] font-semibold leading-tight text-slate-300">
                          {formatIPODate(value, "--")}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-800 pt-3">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Sentiment</span>
                  <span className={`rounded-full border px-2.5 py-1 text-[10px] font-black ${mobileSentimentColor(ipo.sentiment || "Neutral")}`}>
                    {ipo.sentiment || "Neutral"}
                  </span>
                </div>

                <Link
                  href={`/ipo/${ipo.slug || createSlug(ipo.name)}`}
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-green-500 px-4 py-3 text-sm font-black text-white transition hover:bg-green-400"
                >
                  <MdAnalytics aria-hidden="true" className="size-5" />
                  Full IPO Analysis
                </Link>
                </article>
              );
            })}
          </div> :

        <div className="mobile-table-shell overflow-hidden rounded-xl border border-slate-700/70 bg-slate-900 shadow-sm">

          <p className="border-b border-slate-800 px-4 py-2 text-xs font-bold text-slate-400 lg:hidden" aria-hidden="true">
            Swipe horizontally to view all IPO details →
          </p>

          <div
            ref={tableScrollRef}
            onScroll={(event) =>
              sessionStorage.setItem(
                "home-ipo-table-scroll",
                String(event.currentTarget.scrollLeft)
              )
            }
            className="mobile-table-scroll overflow-x-auto"
            data-mobile-table="home-ipos"
          >

            <table className="w-full min-w-[920px] border-collapse max-lg:min-w-[960px]">

              <thead className="sticky top-0 bg-slate-950">

                <tr className="border-b border-slate-700">

                  <th className="border-b border-slate-700/60 px-3 py-2.5 text-left text-[11px] tracking-wide font-black uppercase text-slate-500 max-lg:sticky max-lg:left-0 max-lg:z-30 max-lg:bg-slate-950 max-lg:px-3 max-lg:py-3 max-sm:px-2 max-sm:py-2 max-sm:text-[10px]">
                    IPO NAME
                  </th>

                  <th className="border-b border-slate-700/60 px-3 py-2.5 text-left text-[11px] tracking-wide font-black uppercase text-slate-500 max-lg:px-3 max-lg:py-3 max-sm:px-2 max-sm:py-2 max-sm:text-[10px]">
                    TYPE
                  </th>

                  <th className="border-b border-slate-700/60 px-3 py-2.5 text-left text-[11px] tracking-wide font-black uppercase text-slate-500 max-lg:px-3 max-lg:py-3 max-sm:px-2 max-sm:py-2 max-sm:text-[10px]">
                    SENTIMENT
                  </th>

                  <th className="border-b border-slate-700/60 px-3 py-2.5 text-left text-[11px] tracking-wide font-black uppercase text-slate-500 max-lg:px-3 max-lg:py-3 max-sm:px-2 max-sm:py-2 max-sm:text-[10px]">
                    GMP
                  </th>

                  <th className="border-b border-slate-700/60 px-3 py-2.5 text-left text-[11px] tracking-wide font-black uppercase text-slate-500 max-lg:px-3 max-lg:py-3 max-sm:px-2 max-sm:py-2 max-sm:text-[10px]">
                    EST. GAIN
                  </th>

                  <th className="border-b border-slate-700/60 px-3 py-2.5 text-left text-[11px] tracking-wide font-black uppercase text-slate-500 max-sm:px-2 max-sm:py-2 max-sm:text-[10px]">
                    PRICE BAND
                  </th>

                  <th className="border-b border-slate-700/60 px-3 py-2.5 text-left text-[11px] tracking-wide font-black uppercase text-slate-500 max-sm:px-2 max-sm:py-2 max-sm:text-[10px]">
                    OPEN
                  </th>

                  <th className="border-b border-slate-700/60 px-3 py-2.5 text-left text-[11px] tracking-wide font-black uppercase text-slate-500 max-sm:px-2 max-sm:py-2 max-sm:text-[10px]">
                    CLOSE
                  </th>

                  <th className="border-b border-slate-700/60 px-3 py-2.5 text-left text-[11px] tracking-wide font-black uppercase text-slate-500 max-sm:px-2 max-sm:py-2 max-sm:text-[10px]">
                    SUBSCRIPTION
                  </th>

                  <th className="border-b border-slate-700/60 px-3 py-2.5 text-left text-[11px] tracking-wide font-black uppercase text-slate-500 max-lg:px-3 max-lg:py-3 max-sm:px-2 max-sm:py-2 max-sm:text-[10px]">
                    STATUS
                  </th>

                </tr>

              </thead>

              <tbody>

                {displayedIPOs.map((ipo) => {
                  const tableCTA = getHomeTableCTAState(ipo, today);
                  const displayStatus = getIPOStatus(ipo, today);

                  return (
  <tr
    key={ipo.name}
    className="cursor-pointer transition-colors duration-150 hover:bg-slate-800/70"
  >
    <td className="border-b border-slate-700/60 px-3 py-2.5 max-lg:sticky max-lg:left-0 max-lg:z-20 max-lg:w-[180px] max-lg:min-w-[180px] max-lg:bg-slate-900 max-lg:px-3 max-lg:py-3 max-sm:w-[160px] max-sm:min-w-[160px] max-sm:px-2 max-sm:py-2">
      <div className="flex flex-col">
        <Link
          href={`/ipo/${ipo.slug || createSlug(ipo.name)}`}
          className={`text-[15px] font-black leading-tight max-lg:text-sm max-sm:text-xs ${
            ipo.type.toUpperCase() === "MAINBOARD"
              ? "text-sky-400"
              : ipo.type.toUpperCase() === "SME"
                ? "text-yellow-400"
                : "text-white"
          }`}
        >
          {ipo.name}
        </Link>

        <span className="mt-0.5 text-[11px] font-semibold text-slate-500 max-lg:hidden">
          Click to view dashboard →
        </span>

        {tableCTA.kind === "apply" && tableCTA.url ? (
          <a
            href={tableCTA.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => event.stopPropagation()}
            className="mt-1.5 w-fit rounded-lg bg-green-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-green-400 max-lg:inline-flex max-lg:min-h-12 max-lg:items-center max-sm:mt-1 max-sm:!min-h-0 max-sm:py-1 max-sm:text-[10px]"
          >
            Apply IPO
          </a>
        ) : tableCTA.kind === "apply" ? (
          <button
            type="button"
            disabled
            onClick={(event) => event.stopPropagation()}
            className="mt-1.5 w-fit rounded-lg bg-green-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition disabled:cursor-not-allowed disabled:opacity-60 max-lg:inline-flex max-lg:min-h-12 max-lg:items-center max-sm:mt-1 max-sm:!min-h-0 max-sm:py-1 max-sm:text-[10px]"
          >
            Apply IPO
          </button>
        ) : tableCTA.kind === "apply-soon" ? (
          <button
            type="button"
            disabled
            onClick={(event) => event.stopPropagation()}
            className="mt-1.5 w-fit rounded-lg bg-green-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition disabled:cursor-not-allowed disabled:opacity-60 max-lg:inline-flex max-lg:min-h-12 max-lg:items-center max-sm:mt-1 max-sm:!min-h-0 max-sm:py-1 max-sm:text-[10px]"
          >
            Apply Soon
          </button>
        ) : tableCTA.kind === "status" && tableCTA.url ? (
          <a
            href={tableCTA.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => event.stopPropagation()}
            className="mt-1.5 w-fit rounded-lg bg-green-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-green-400 max-lg:inline-flex max-lg:min-h-12 max-lg:items-center max-sm:mt-1 max-sm:!min-h-0 max-sm:py-1 max-sm:text-[10px]"
          >
            Allotment Status
          </a>
        ) : tableCTA.kind === "status" ? (
          <button
            type="button"
            disabled
            onClick={(event) => event.stopPropagation()}
            className="mt-1.5 w-fit rounded-lg bg-green-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition disabled:cursor-not-allowed disabled:opacity-60 max-lg:inline-flex max-lg:min-h-12 max-lg:items-center max-sm:mt-1 max-sm:!min-h-0 max-sm:py-1 max-sm:text-[10px]"
          >
            Allotment Status
          </button>
        ) : tableCTA.kind === "soon" ? (
          <button
            type="button"
            disabled
            onClick={(event) => event.stopPropagation()}
            className="mt-1.5 w-fit rounded-lg bg-yellow-400 px-3 py-1.5 text-xs font-bold text-black transition disabled:cursor-not-allowed disabled:opacity-60 max-lg:inline-flex max-lg:min-h-12 max-lg:items-center max-sm:mt-1 max-sm:!min-h-0 max-sm:py-1 max-sm:text-[10px]"
          >
            Allotment Soon
          </button>
        ) : null}
      </div>
    </td>

    <td className="border-b border-slate-700/60 px-3 py-2.5 max-lg:px-3 max-lg:py-3 max-sm:px-2 max-sm:py-2">
      <span className={`inline-block whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-black max-sm:px-2 max-sm:py-1 max-sm:text-[10px] ${badgeColor(ipo.type)}`}>
        {ipo.type}
      </span>
    </td>

    <td className="border-b border-slate-700/60 px-3 py-2.5 max-lg:px-3 max-lg:py-3 max-sm:px-2 max-sm:py-2">
      <span className={`inline-block whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-black max-sm:px-2 max-sm:py-1 max-sm:text-[10px] ${badgeColor(ipo.sentiment || "Neutral")}`}>
        {ipo.sentiment || "Neutral"}
      </span>
    </td>

    <td className="border-b border-slate-700/60 px-3 py-2.5 max-lg:px-3 max-lg:py-3 max-sm:px-2 max-sm:py-2">
      <span className="text-base font-black text-green-400 max-sm:text-sm">
        {ipo.gmp || "--"}
      </span>
    </td>

    <td className="border-b border-slate-700/60 px-3 py-2.5 max-lg:px-3 max-lg:py-3 max-sm:px-2 max-sm:py-2">
      <span className="text-base font-black text-green-400 max-sm:text-sm">
        {ipo.listingGain || "--"}
      </span>
    </td>

    <td className="whitespace-nowrap border-b border-slate-700/60 px-3 py-2.5 text-sm font-bold max-sm:px-2 max-sm:py-2 max-sm:text-xs">
      {ipo.priceBand}
    </td>

    <td className="whitespace-nowrap border-b border-slate-700/60 px-3 py-2.5 text-sm font-semibold max-sm:px-2 max-sm:py-2 max-sm:text-xs">
      {formatIPODate(ipo.openDate)}
    </td>

    <td className="whitespace-nowrap border-b border-slate-700/60 px-3 py-2.5 text-sm font-semibold max-sm:px-2 max-sm:py-2 max-sm:text-xs">
      {formatIPODate(ipo.closeDate)}
    </td>

    <td className="whitespace-nowrap border-b border-slate-700/60 px-3 py-2.5 text-sm font-bold max-sm:px-2 max-sm:py-2 max-sm:text-xs">
      {ipo.subscription}
    </td>

    <td className="border-b border-slate-700/60 px-3 py-2.5 max-lg:px-3 max-lg:py-3 max-sm:px-2 max-sm:py-2">
      <span className={`inline-block whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-black max-sm:px-2 max-sm:py-1 max-sm:text-[10px] ${badgeColor(displayStatus)}`}>
        {displayStatus}
      </span>
    </td>
  </tr>
                  );
                })}
</tbody>

</table>

</div>

</div>

        }
        {ipoView === "table" && !showAllIPOs && filteredIPOs.length > DEFAULT_IPO_DISPLAY_LIMIT && (
          <div className="mt-4 text-center">
            <button
              type="button"
              onClick={() => setShowAllIPOs(true)}
              className="rounded-lg border border-green-500/40 bg-green-500/15 px-5 py-3 text-sm font-black text-green-400 transition hover:bg-green-500/25"
            >
              View All IPOs →
            </button>
          </div>
        )}

        </>

)}

      </div>
      {slots?.sidebar ? (
        <aside aria-label="Advertisement, IPO GMP and quick links" className="mt-6 min-w-0 xl:mt-0">{slots.sidebar}</aside>
      ) : null}
      </div>
    </section>

    {slots?.afterTable}


    <HomepageFAQ />

    <SuggestionBox />
    
    {/* FOOTER */}

    <footer className="border-t border-slate-800 bg-slate-950">

      <div className="mx-auto max-w-[1500px] px-5 py-12 max-sm:px-4 max-sm:py-8">

        <div className="grid gap-10 md:grid-cols-4">

          <div>

            <h2 className="text-3xl font-black">

              <span className="text-green-400">
                IPO
              </span>
              Web.in

            </h2>

            <p className="mt-4 leading-7 text-slate-400">

              IPOWEB Market Intelligence is an independent IPO
              information platform providing IPO data,
              subscription updates, GMP tracking and
              research-based insights.

            </p>

          </div>

          <div>

            <h3 className="mb-5 text-lg font-black">
              Quick Links
            </h3>

            <div className="space-y-3 text-slate-400">

              <Link href="/">Home</Link>

              <br/>

              <Link href="/ipo-gmp">IPO GMP</Link>

              <br/>

              <Link href="/mainboard-ipo">
                Mainboard IPO
              </Link>

              <br/>

              <Link href="/sme-ipo">
                SME IPO
              </Link>

              <br/>

              <Link href="/current-ipo">
                Current IPOs
              </Link>

            </div>

          </div>

          <div>

            <h3 className="mb-5 text-lg font-black">
              COMPANY
            </h3>

            <div className="space-y-3 text-slate-400">
              <Link href="/about-us">About Us</Link>
              <br/>
              <Link href="/privacy-policy">Privacy Policy</Link>
              <br/>
              <Link href="/terms">Terms &amp; Conditions</Link>
              <br/>
              <Link href="/disclaimer">Disclaimer</Link>
              <br/>
              <Link href="/risk-disclosure">Risk Disclosure</Link>
            </div>

          </div>

          <div>

  <h3 className="mb-5 text-lg font-black">
    Follow Us
  </h3>

  <p className="mb-4 text-slate-400">
    {profileContactLinks.email.value}
  </p>

  <div className="flex gap-5 text-3xl">

    {[
      {
        name: "Instagram",
        href: socialLinks.instagram,
        Icon: FaInstagram,
        className: "cursor-pointer transition hover:scale-110",
      },
      {
        name: "YouTube",
        href: socialLinks.youtube,
        Icon: FaYoutube,
        className: "cursor-pointer text-red-600 transition hover:scale-110",
      },
      {
        name: "WhatsApp",
        href: socialLinks.whatsapp,
        Icon: FaWhatsapp,
        className: "cursor-pointer text-green-500 transition hover:scale-110",
      },
      {
        name: "Telegram",
        href: socialLinks.telegram,
        Icon: FaTelegramPlane,
        className: "cursor-pointer text-sky-400 transition hover:scale-110",
      },
      {
        name: "X",
        href: socialLinks.x,
        Icon: FaXTwitter,
        className: "cursor-pointer transition hover:scale-110",
      },
      {
        name: "LinkedIn",
        href: socialLinks.LinkedIn,
        Icon: FaLinkedin,
        className: "cursor-pointer transition hover:scale-110",
      },
    ].map(({ name, href, Icon, className }) =>
      href ? (
        <a
          key={name}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={name}
        >
          <Icon className={className} />
        </a>
      ) : (
        <span key={name} aria-disabled="true" aria-label={name}>
          <Icon className={className} />
        </span>
      )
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

  </main>

);
}
