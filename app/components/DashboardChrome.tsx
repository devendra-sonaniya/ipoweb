"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useHeaderMenus } from "@/app/components/useHeaderMenus";
import { FaInstagram, FaTelegramPlane, FaWhatsapp, FaYoutube } from "react-icons/fa";
import { FaXTwitter, FaLinkedin } from "react-icons/fa6";
import { brokerLinks } from "@/lib/brokerLinks";
import { profileContactLinks } from "@/lib/profileContactLinks";
import { socialLinks } from "@/lib/socialLinks";

type HeaderIPO = { name: string; slug?: string; type?: string };

const primaryNavigation = [
  { href: "/", label: "Home" },
  { href: "/ipo-gmp", label: "IPO GMP" },
  { href: "/mainboard-ipo", label: "Mainboard IPO" },
  { href: "/sme-ipo", label: "SME IPO" },
  { href: "/upcoming-ipo", label: "Upcoming IPO" },
  { href: "/ipo-subscription", label: "Subscription" },
  { href: "/market-news", label: "Market News" },
  { href: "/ipo-allotment-status", label: "Allotment Status", accent: "yellow" },
];

const hamburgerNavigation = [
  { href: "/current-ipo", label: "Current IPOs", icon: "🟢" },
  { href: "/ipo-subscription", label: "IPO Subscription", icon: "📊" },
  { href: "/ipo-listing", label: "Listed IPOs", icon: "📈" },
  { href: "/ipo-calendar", label: "IPO Calendar", icon: "📅" },
  { href: "/ipo-faq", label: "FAQs", icon: "❓" }
];

// Desktop (lg+) shows these inline; every other link lives in the "More" dropdown. Mobile drawer lists all.
const desktopInlineHrefs = ["/", "/ipo-gmp", "/mainboard-ipo", "/sme-ipo", "/upcoming-ipo", "/market-news"];
const desktopInlineNavigation = primaryNavigation.filter((item) => desktopInlineHrefs.includes(item.href));
const desktopMoreNavigation = [
  ...primaryNavigation.filter((item) => !desktopInlineHrefs.includes(item.href)),
  ...hamburgerNavigation.filter((item) => !primaryNavigation.some((primary) => primary.href === item.href)),
];

const subscribeToTheme = (onStoreChange: () => void) => {
  window.addEventListener("ipoweb-theme-change", onStoreChange);
  return () => window.removeEventListener("ipoweb-theme-change", onStoreChange);
};
const getCurrentTheme = () => document.documentElement.classList.contains("dark");
const getServerTheme = () => false;

function createSlug(name: string) {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export function DashboardHeader({ ipos }: { ipos: HeaderIPO[] }) {
  // One dropdown open at a time; outside press / Escape closes it.
  const { openMenu, toggleMenu, closeMenus, navTriggerRef, navDrawerRef, moreRef, applyRef, contactRef } = useHeaderMenus();
  const menuOpen = openMenu === "nav";
  const moreOpen = openMenu === "more";
  const contactOpen = openMenu === "contact";
  const applyOpen = openMenu === "apply";
  const [search, setSearch] = useState("");
  const darkMode = useSyncExternalStore(subscribeToTheme, getCurrentTheme, getServerTheme);
  const matchingIPOs = useMemo(() => {
    const key = search.trim().toLowerCase();
    return key ? ipos.filter((ipo) => ipo.name.toLowerCase().includes(key)) : [];
  }, [ipos, search]);

  useEffect(() => {
    if (!menuOpen || window.innerWidth >= 1024) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [menuOpen]);

  const toggleTheme = () => {
    const nextDarkMode = !darkMode;
    document.documentElement.classList.toggle("dark", nextDarkMode);
    document.documentElement.dataset.theme = nextDarkMode ? "dark" : "light";
    localStorage.setItem("ipoweb-theme", nextDarkMode ? "dark" : "light");
    window.dispatchEvent(new Event("ipoweb-theme-change"));
  };
  const openSearchResult = (ipo: HeaderIPO) => {
    window.location.href = `/ipo/${ipo.slug || createSlug(ipo.name)}`;
  };

  return (
    <header className="sticky top-0 z-50 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
      <div className="mobile-safe-area mx-auto flex max-w-[1500px] items-center justify-between gap-5 px-5 py-5 lg:gap-4 max-lg:justify-start max-lg:gap-2 max-lg:py-3 max-sm:gap-1.5">
        <div ref={navTriggerRef} className="relative lg:hidden">
          <button type="button" onClick={() => toggleMenu("nav")} aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"} aria-expanded={menuOpen} className="flex min-h-12 min-w-12 items-center justify-center rounded-lg p-2 text-2xl transition active:scale-95 hover:bg-slate-800">☰</button>
          {menuOpen && (
            <div className="absolute left-0 top-full mt-2 w-64 rounded-xl border border-slate-700 bg-slate-900 p-2 shadow-2xl max-lg:hidden">
              {hamburgerNavigation.map((item) => (
                <Link key={item.href} href={item.href} onClick={() => closeMenus()} className={`block rounded-lg px-3 py-3 font-bold transition hover:bg-slate-800 ${"accent" in item && item.accent === "yellow" ? "text-yellow-400 hover:text-yellow-300" : "text-white"}`}>{item.icon} {item.label}</Link>
              ))}
              <div className="mt-2 border-t border-slate-800 pt-2">
                <button onClick={toggleTheme} className="flex w-full items-center justify-between rounded-lg px-3 py-3 font-bold text-white transition hover:bg-slate-800"><span>{darkMode ? "🌙 Dark Mode" : "☀️ Light Mode"}</span><span className="text-sm text-slate-400">{darkMode ? "ON" : "OFF"}</span></button>
              </div>
            </div>
          )}
        </div>

        <Link href="/" className="shrink-0 whitespace-nowrap text-3xl font-black tracking-tight max-md:text-2xl max-sm:text-lg"><span className="text-green-400">IPO</span>Web.in</Link>

        <div className="hidden min-w-0 flex-1 md:block lg:max-xl:hidden">
          <input value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && matchingIPOs[0]) openSearchResult(matchingIPOs[0]); }} placeholder="Search IPO..." className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 outline-none transition focus:border-green-400" />
        </div>

        <nav className="hidden shrink-0 items-center gap-4 whitespace-nowrap text-sm font-bold text-white lg:flex xl:gap-5">
          {desktopInlineNavigation.map((item) => (
            <Link key={item.href} href={item.href} className="hover:text-green-400">{item.href === "/mainboard-ipo" ? <>Mainboard <span className="text-sky-400">IPO</span></> : item.label}</Link>
          ))}
          <div ref={moreRef} className="relative">
            <button type="button" onClick={() => toggleMenu("more")} aria-expanded={moreOpen} aria-haspopup="true" className="hover:text-green-400">More <span aria-hidden="true">▾</span></button>
            {moreOpen && (
              <div className="absolute right-0 top-full z-50 mt-3 w-60 rounded-xl border border-slate-700 bg-slate-900 p-2 shadow-2xl">
                {desktopMoreNavigation.map((item) => (
                  <Link key={item.href} href={item.href} onClick={closeMenus} className={`block rounded-lg px-3 py-2.5 font-bold transition hover:bg-slate-800 ${"accent" in item && item.accent === "yellow" ? "text-yellow-400 hover:text-yellow-300" : "text-white"}`}>{"icon" in item ? <span aria-hidden="true">{item.icon} </span> : null}{item.label}</Link>
                ))}
                <button type="button" onClick={() => { toggleTheme(); closeMenus(); }} className="mt-1 flex w-full items-center justify-between rounded-lg border-t border-slate-800 px-3 py-2.5 font-bold text-white transition hover:bg-slate-800"><span>{darkMode ? "🌙 Dark Mode" : "☀️ Light Mode"}</span><span className="text-xs text-slate-400">{darkMode ? "ON" : "OFF"}</span></button>
              </div>
            )}
          </div>
        </nav>

        <div ref={applyRef} className="relative max-lg:ml-auto">
          <button type="button" onClick={() => toggleMenu("apply")} aria-expanded={applyOpen} aria-haspopup="true" className="min-h-12 whitespace-nowrap rounded-lg bg-green-500 px-5 py-2.5 font-black text-slate-950 transition active:scale-95 hover:bg-green-400 max-sm:px-2 max-sm:text-[11px]">Apply IPO</button>
          {applyOpen && (
            <div className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-slate-700 bg-slate-900 p-2 shadow-2xl">
              {brokerLinks.map((broker) => (
                <a key={broker.name} href={broker.url || undefined} target={broker.url ? "_blank" : undefined} rel={broker.url ? "noopener noreferrer" : undefined} aria-disabled={!broker.url} tabIndex={broker.url ? undefined : -1} onClick={broker.url ? closeMenus : (event) => event.preventDefault()} className="flex items-center gap-3 rounded-lg px-3 py-3 font-bold text-white transition hover:bg-slate-800"><span className="flex size-[22px] min-w-[22px] shrink-0 items-center justify-center"><Image src={broker.logo} alt={broker.name} width={22} height={22} className="size-[22px] object-contain" /></span>{broker.name}</a>
              ))}
            </div>
          )}
        </div>

        <div ref={contactRef} className="relative">
          <button type="button" onClick={() => toggleMenu("contact")} aria-label={contactOpen ? "Close account and contact menu" : "Open account and contact menu"} aria-expanded={contactOpen} className="flex min-h-12 min-w-12 items-center justify-center rounded-full border border-slate-700 p-2 transition active:scale-95 hover:border-green-400">👤</button>
          {contactOpen && (
            <div className="absolute right-0 top-full mt-2 w-64 rounded-xl border border-slate-700 bg-slate-900 p-3 shadow-2xl">
              <div className="border-b border-slate-800 py-3"><p className="px-3 pb-2 text-xs font-black uppercase text-slate-500">Contact Us</p><a href={profileContactLinks.email.href} className="block rounded-lg px-3 py-2 font-bold text-white transition hover:bg-slate-800">📧 {profileContactLinks.email.label}<span className="block text-sm font-normal text-slate-400">{profileContactLinks.email.value}</span></a></div>
              <div className="border-b border-slate-800 py-3">{[["/about-us", "About Us"], ["/our-team", "Our Team"], ["/advertisement", "Advertisement"]].map(([href, label]) => <Link key={href} href={href} onClick={() => closeMenus()} className="block rounded-lg px-3 py-2 font-bold text-white transition hover:bg-slate-800">{label}</Link>)}</div>
              <div className="pt-3">{[["/privacy-policy", "Privacy Policy"], ["/terms", "Terms & Conditions"], ["/disclaimer", "Disclaimer"], ["/risk-disclosure", "Risk Disclosure"]].map(([href, label]) => <Link key={href} href={href} onClick={() => closeMenus()} className="block rounded-lg px-3 py-2 font-bold text-slate-400 transition hover:bg-slate-800">{label}</Link>)}</div>
            </div>
          )}
        </div>
      </div>

      {menuOpen && (
        <div ref={navDrawerRef} className="mobile-drawer mobile-safe-area border-t border-slate-800 bg-slate-950 px-5 py-5 max-lg:fixed max-lg:inset-x-0 max-lg:top-[73px] max-lg:z-50 max-lg:h-[calc(100dvh-73px)] max-lg:overflow-y-auto lg:static">
          <div className="mb-4 md:hidden">
            <input autoFocus type="search" inputMode="search" enterKeyHint="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search IPO..." aria-label="Search IPOs" className="min-h-12 w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-base outline-none transition focus:border-green-400 focus:ring-2 focus:ring-green-400/30" />
            {matchingIPOs.length > 0 && <div className="mt-2 overflow-hidden rounded-xl border border-slate-700 bg-slate-900">{matchingIPOs.slice(0, 5).map((ipo) => <button key={ipo.name} type="button" onClick={() => openSearchResult(ipo)} className="flex min-h-12 w-full items-center px-4 text-left text-sm font-bold hover:bg-slate-800">{ipo.name}</button>)}</div>}
          </div>
          <nav aria-label="Mobile navigation" className="font-bold text-white lg:hidden">
            <div className="flex flex-col gap-1">{primaryNavigation.map((item) => <Link key={item.href} href={item.href} onClick={() => closeMenus()} className={`flex items-center rounded-lg px-3 py-2 transition hover:bg-slate-900 ${"accent" in item && item.accent === "yellow" ? "text-yellow-400 hover:text-yellow-300" : "hover:text-green-400"}`}>{item.href === "/mainboard-ipo" ? <>Mainboard <span className="ml-1 text-sky-400">IPO</span></> : item.label}</Link>)}</div>
            <div className="mt-3 border-t border-slate-800 pt-3">{hamburgerNavigation.filter((item) => !primaryNavigation.some((primary) => primary.href === item.href)).map((item) => <Link key={item.href} href={item.href} onClick={() => closeMenus()} className="flex items-center gap-2 rounded-lg px-3 py-2 transition hover:bg-slate-900 hover:text-green-400"><span aria-hidden="true">{item.icon}</span>{item.label}</Link>)}</div>
            <div className="mt-3 border-t border-slate-800 pt-3"><button type="button" onClick={toggleTheme} className="flex w-full items-center justify-between rounded-lg px-3 py-2 transition hover:bg-slate-900"><span>{darkMode ? "🌙 Dark Mode" : "☀️ Light Mode"}</span><span className="text-sm text-slate-400">{darkMode ? "ON" : "OFF"}</span></button></div>
          </nav>
        </div>
      )}
    </header>
  );
}

export function DashboardFooter() {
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
          <div><h2 className="text-3xl font-black"><span className="text-green-400">IPO</span>Web.in</h2><p className="mt-4 leading-7 text-slate-400">IPOWEB Market Intelligence is an independent IPO information platform providing IPO data, subscription updates, GMP tracking and research-based insights.</p></div>
          <div><h3 className="mb-5 text-lg font-black">Quick Links</h3><div className="space-y-3 text-slate-400"><Link href="/ipo-gmp">IPO GMP Today</Link><br /><Link href="/current-ipo">Current IPOs</Link><br /><Link href="/upcoming-ipo">Upcoming IPOs</Link><br /><Link href="/ipo-subscription">IPO Subscription</Link><br /><Link href="/ipo-listing">Listed IPOs</Link></div></div>
          <div><h3 className="mb-5 text-lg font-black">COMPANY</h3><div className="space-y-3 text-slate-400"><Link href="/about-us">About Us</Link><br /><Link href="/our-team">Our Team</Link><br /><Link href="/privacy-policy">Privacy Policy</Link><br /><Link href="/terms">Terms &amp; Conditions</Link><br /><Link href="/disclaimer">Disclaimer</Link><br /><Link href="/risk-disclosure">Risk Disclosure</Link></div></div>
          <div><h3 className="mb-5 text-lg font-black">Follow Us</h3><p className="mb-4 text-slate-400">{profileContactLinks.email.value}</p><div className="flex gap-5 text-3xl">{footerSocials.map(({ name, href, Icon, className }) => href ? <a key={name} href={href} target="_blank" rel="noopener noreferrer" aria-label={name}><Icon className={className} /></a> : <span key={name} aria-disabled="true" aria-label={name}><Icon className={className} /></span>)}</div></div>
        </div>
        <section className="mt-12 border-y border-slate-800 bg-slate-900 px-6 py-6 text-center text-xs text-slate-300 max-sm:px-4"><p className="mx-auto max-w-5xl leading-6">Disclaimer: IPOWeb.in is an independent IPO information and market research platform created to help users understand IPOs and related market information more easily. The information provided on this website is for educational and informational purposes and is not intended to be personalized investment advice. We are not a SEBI-registered Investment Adviser. The information presented on IPOWeb.in is compiled from various publicly available sources. While we make reasonable efforts to keep the information accurate and updated, we do not independently guarantee or claim the accuracy or completeness of every fact, figure, or data point presented on the platform. IPO data, GMP, subscription figures, valuations and estimated listing gains may change from time to time. Market investments are subject to risk, and past performance or estimates do not guarantee future results.</p></section>
        <div className="pt-6 text-center text-sm text-slate-500">© 2026 IPOWeb.in • All Rights Reserved.</div>
      </div>
    </footer>
  );
}
