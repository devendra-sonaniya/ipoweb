import Link from "next/link";
import { DashboardFooter, DashboardHeader } from "@/app/components/DashboardChrome";

const CONTACT_EMAIL = "ipowebsupport@gmail.com";

const OPPORTUNITIES = [
  ["🖼️", "Display Banner Advertising"],
  ["📰", "Sponsored Articles & Brand Features"],
  ["💳", "Fintech & Financial Product Promotions"],
  ["🤝", "Brand Partnerships"],
  ["🎯", "Custom Advertising Campaigns"],
] as const;

const WHY = [
  "Reach an IPO and stock market-focused audience.",
  "Promote relevant financial products and services.",
  "Build brand awareness through targeted placements.",
  "Explore customized advertising opportunities.",
] as const;

function SectionHeading({ eyebrow, title, id }: { eyebrow: string; title: string; id: string }) {
  return (
    <div className="mb-6">
      <p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-400">{eyebrow}</p>
      <h2 id={id} className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">{title}</h2>
    </div>
  );
}

export default function AdvertisementPage() {
  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <DashboardHeader ipos={[]} />

      <section className="ipoweb-navy relative overflow-hidden bg-[#0b1736]">
        <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="relative mx-auto max-w-6xl px-5 pb-14 pt-8 max-md:px-4 sm:pb-20">
          <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
            <Link href="/" className="hover:text-green-400">Home</Link> <span aria-hidden="true">›</span> <span aria-current="page">Advertisement</span>
          </nav>
          <h1 className="mt-10 text-4xl font-black tracking-tight sm:text-5xl">Advertise with <span className="text-emerald-400">IPOWEB</span></h1>
          <p className="mt-4 text-lg font-bold text-slate-200 sm:text-xl">Connect Your Brand with India&apos;s IPO &amp; Stock Market Audience.</p>
          <div className="mt-5 max-w-3xl space-y-3 text-sm leading-7 text-slate-300 sm:text-base">
            <p>IPOWEB provides a platform for brands, financial institutions, fintech companies and market-related businesses to connect with an audience interested in IPOs, stock market updates, financial research and market intelligence.</p>
            <p>We offer advertising and brand partnership opportunities designed to improve brand visibility and reach a relevant financial market audience.</p>
          </div>
          <a href={`mailto:${CONTACT_EMAIL}`} className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-500 px-5 text-sm font-black text-slate-950 transition hover:bg-emerald-400">
            <span aria-hidden="true">✉️</span> Contact Our Team
          </a>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-14 px-5 py-12 max-md:px-4 sm:py-16">
        <section aria-labelledby="opportunities">
          <SectionHeading eyebrow="What we offer" title="Advertising Opportunities" id="opportunities" />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {OPPORTUNITIES.map(([icon, label]) => (
              <li key={label} className="flex items-center gap-4 rounded-2xl border border-slate-700/60 bg-slate-900 p-5 shadow-lg shadow-black/20 transition hover:-translate-y-0.5 hover:border-emerald-500/40">
                <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xl">{icon}</span>
                <span className="font-black">{label}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="why" className="rounded-3xl border border-slate-700/60 bg-gradient-to-br from-[#0b1736] to-slate-900 p-6 shadow-xl shadow-black/30 sm:p-10">
          <SectionHeading eyebrow="Why IPOWEB" title="Why Advertise with IPOWEB?" id="why" />
          <ul className="grid gap-4 sm:grid-cols-2">
            {WHY.map((item) => (
              <li key={item} className="flex gap-3 leading-7 text-slate-200">
                <span aria-hidden="true" className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-xs font-black text-emerald-400">✓</span>
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="contact" className="rounded-3xl border border-emerald-500/30 bg-emerald-500/5 p-6 text-center sm:p-10">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-400">Get in touch</p>
          <h2 id="contact" className="mt-2 text-2xl font-black tracking-tight sm:text-4xl">Let&apos;s Work Together</h2>
          <p className="mx-auto mt-4 max-w-2xl leading-7 text-slate-200">Interested in advertising or partnering with IPOWEB?</p>
          <p className="mx-auto mt-2 max-w-2xl leading-7 text-slate-300">Contact our team to discuss advertising opportunities, available placements and partnership options.</p>
          <p className="mt-6 text-sm font-black uppercase tracking-wider text-slate-400">Email</p>
          <a href={`mailto:${CONTACT_EMAIL}`} className="mt-2 inline-flex min-h-11 max-w-full items-center gap-2 break-all rounded-xl border border-emerald-500/50 bg-slate-900 px-5 py-2 text-lg font-black text-emerald-400 transition hover:bg-emerald-500/10 sm:text-xl">
            <span aria-hidden="true">✉️</span> {CONTACT_EMAIL}
          </a>
        </section>

        <section aria-labelledby="transparency" className="rounded-2xl border border-slate-700/60 bg-slate-900 p-6">
          <h2 id="transparency" className="flex items-center gap-2 text-lg font-black"><span aria-hidden="true">🛡️</span> Transparency Statement</h2>
          <p className="mt-3 leading-7 text-slate-300">All paid promotions and sponsored content are clearly identified. Advertising does not influence IPOWEB&apos;s independent research, data presentation or editorial decisions.</p>
        </section>
      </div>

      <DashboardFooter />
    </main>
  );
}
