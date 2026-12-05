import Image from "next/image";
import Link from "next/link";
import { DashboardFooter, DashboardHeader } from "@/app/components/DashboardChrome";

type Member = {
  name: string;
  designation: string;
  department: string;
  responsibilities: string[];
  /** Path under /public, e.g. "/images/team/arun-shakti.jpg". Leave unset to show the placeholder. */
  photo?: string;
  /** CSS object-position keeping the face in frame for the 4:5 crop. */
  photoPosition?: string;
  badge?: string;
};

const LEADERSHIP: Member[] = [
  {
    name: "Arun Shakti",
    designation: "Founder & CEO",
    photo: "/images/team/arun-shakti.jpg",
    photoPosition: "50% 20%",
    department: "Vision, Leadership & Business Strategy",
    badge: "Founder",
    responsibilities: [
      "IPOWEB vision and long-term direction.",
      "Leadership and business strategy.",
      "Product vision and overall execution.",
      "Building IPOWEB into a leading Indian IPO Market Intelligence Platform.",
    ],
  },
  {
    name: "Devesh Sonaniya",
    designation: "Co-Founder & Head of IPO Research",
    department: "IPO Analysis & Market Research",
    badge: "Co-Founder · Overall Development",
    responsibilities: [
      "Overall product development.",
      "IPO fundamentals and financial research.",
      "Company financial performance analysis.",
      "IPO valuation and market research.",
      "Research-driven IPO intelligence.",
    ],
  },
];

const TEAM: Member[] = [
  {
    name: "Ghansyam Bhesaniya",
    designation: "Head of Technology",
    department: "Product Engineering & AI Systems",
    responsibilities: ["Platform development.", "AI systems and automation.", "Technology infrastructure.", "Engineering and technical improvements."],
  },
  {
    name: "Aman Daliya",
    designation: "Head of Data Intelligence",
    photo: "/images/team/aman-daliya.jpg",
    photoPosition: "47% 20%",
    department: "Data Analytics & Intelligence",
    responsibilities: ["IPO data management.", "Market signals and data analytics.", "Data validation and accuracy.", "Analytical intelligence systems."],
  },
  {
    name: "Sheetal Patel",
    designation: "Head of Content & Communications",
    photo: "/images/team/sheetal-patel.jpg",
    photoPosition: "50% 12%",
    department: "Editorial, News & Investor Education",
    responsibilities: ["IPO news and market updates.", "Financial content and editorial management.", "Market communication.", "Investor education."],
  },
];

const PHILOSOPHY = [
  ["🛡️", "Trust & Transparency", "Accurate, transparent and source-backed information."],
  ["🔍", "Intelligent Research", "Research-driven IPO insights and financial analysis."],
  ["📊", "Data Accuracy", "Verified and structured IPO market data."],
  ["⚙️", "Technology First", "Technology-led intelligence and automation systems."],
] as const;

const initials = (name: string) => name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

/** Same 4:5 frame for every profile; a neutral initials placeholder until a real photo is added. */
function Photo({ member, sizes }: { member: Member; sizes: string }) {
  return (
    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-xl border border-slate-700/60 bg-gradient-to-br from-slate-800 to-[#0b1736]">
      {member.photo ? (
        <Image src={member.photo} alt={`Portrait of ${member.name}, ${member.designation} at IPOWEB`} fill sizes={sizes} style={{ objectPosition: member.photoPosition ?? "50% 20%" }} className="object-cover transition duration-500 group-hover:scale-[1.03]" />
      ) : (
        <div role="img" aria-label={`Photo placeholder for ${member.name}`} className="flex h-full items-center justify-center">
          <span aria-hidden="true" className="flex h-24 w-24 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-3xl font-black tracking-wide text-emerald-300">{initials(member.name)}</span>
        </div>
      )}
    </div>
  );
}

function Responsibilities({ items }: { items: string[] }) {
  return (
    <ul className="mt-4 space-y-2 text-sm leading-6 text-slate-300">
      {items.map((r) => (
        <li key={r} className="flex gap-2.5"><span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />{r}</li>
      ))}
    </ul>
  );
}

function LeaderCard({ member }: { member: Member }) {
  return (
    <article className="group grid gap-6 rounded-2xl border border-slate-700/60 bg-slate-900 p-5 shadow-lg shadow-black/20 transition hover:-translate-y-0.5 hover:border-emerald-500/40 hover:shadow-emerald-500/5 sm:grid-cols-[200px_1fr] sm:p-6 lg:grid-cols-[220px_1fr]">
      <div className="mx-auto w-full max-w-[240px] sm:max-w-none"><Photo member={member} sizes="(min-width: 640px) 220px, 240px" /></div>
      <div className="min-w-0">
        {member.badge ? <p className="inline-flex rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-emerald-300">{member.badge}</p> : null}
        <h3 className="mt-3 text-2xl font-black tracking-tight text-white">{member.name}</h3>
        <p className="mt-1 font-bold text-emerald-400">{member.designation}</p>
        <p className="mt-1 text-sm text-slate-400">{member.department}</p>
        <div className="mt-5 border-t border-slate-700/60 pt-4">
          <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400">Responsibilities</h4>
          <Responsibilities items={member.responsibilities} />
        </div>
      </div>
    </article>
  );
}

function TeamCard({ member }: { member: Member }) {
  return (
    <article className="group flex flex-col rounded-2xl border border-slate-700/60 bg-slate-900 p-5 shadow-lg shadow-black/20 transition hover:-translate-y-0.5 hover:border-emerald-500/40">
      <div className="mx-auto w-full max-w-[240px] sm:max-w-none"><Photo member={member} sizes="(min-width: 1024px) 380px, (min-width: 640px) 45vw, 240px" /></div>
      <h3 className="mt-5 text-xl font-black tracking-tight text-white">{member.name}</h3>
      <p className="mt-1 font-bold text-emerald-400">{member.designation}</p>
      <p className="mt-1 text-sm text-slate-400">{member.department}</p>
      <div className="mt-4 border-t border-slate-700/60 pt-4">
        <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400">Responsibilities</h4>
        <Responsibilities items={member.responsibilities} />
      </div>
    </article>
  );
}

function SectionHeading({ eyebrow, title, id }: { eyebrow: string; title: string; id: string }) {
  return (
    <div className="mb-6">
      <p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-400">{eyebrow}</p>
      <h2 id={id} className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">{title}</h2>
    </div>
  );
}

export default function OurTeamPage() {
  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <DashboardHeader ipos={[]} />

      <section className="ipoweb-navy relative overflow-hidden bg-[#0b1736]">
        <div aria-hidden="true" className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="relative mx-auto max-w-6xl px-5 pb-14 pt-8 max-md:px-4 sm:pb-20">
          <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
            <Link href="/" className="hover:text-green-400">Home</Link> <span aria-hidden="true">›</span> <span aria-current="page">Our Team</span>
          </nav>
          <p className="mt-10 text-xs font-black uppercase tracking-[0.25em] text-emerald-400">Our Team</p>
          <h1 className="mt-3 text-4xl font-black tracking-tight sm:text-5xl lg:text-6xl">THE MINDS BEHIND <span className="text-emerald-400">IPOWEB</span></h1>
          <p className="mt-4 text-lg font-bold text-slate-200 sm:text-xl">5 People. One Vision. A New Perspective on IPO Intelligence.</p>
          <div className="mt-5 max-w-3xl space-y-3 text-sm leading-7 text-slate-300 sm:text-base">
            <p>IPOWEB is built by a passionate team combining leadership, IPO research, technology, data intelligence and financial communication.</p>
            <p>Our mission is to change the way India understands IPOs and build a trusted IPO Market Intelligence Platform.</p>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-16 px-5 py-12 max-md:px-4 sm:py-16">
        <section aria-labelledby="leadership">
          <SectionHeading eyebrow="Leadership" title="Leadership & Founders" id="leadership" />
          <div className="grid gap-6 lg:grid-cols-2">{LEADERSHIP.map((m) => <LeaderCard key={m.name} member={m} />)}</div>
        </section>

        <section aria-labelledby="team">
          <SectionHeading eyebrow="Team" title="Technology, Data & Communications Team" id="team" />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{TEAM.map((m) => <TeamCard key={m.name} member={m} />)}</div>
        </section>

        <section aria-labelledby="vision" className="relative overflow-hidden rounded-3xl border border-slate-700/60 bg-gradient-to-br from-[#0b1736] to-slate-900 p-6 shadow-xl shadow-black/30 sm:p-10">
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />
          <div className="relative">
            <p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-400">Our Vision</p>
            <h2 id="vision" className="mt-2 text-2xl font-black tracking-tight sm:text-4xl">Changing the Way India Understands IPOs.</h2>
            <div className="mt-5 max-w-3xl space-y-3 leading-7 text-slate-300">
              <p>We do not want to build just another IPO information website.</p>
              <p>Our ambition is to combine technology, verified data, financial research and market intelligence into one platform.</p>
              <p>We aim to make IPO information more accessible, transparent and easier to understand for investors across India.</p>
            </div>
            <p className="mt-7 border-l-4 border-emerald-400 pl-4 text-lg font-black text-white sm:text-xl">Our ambition: To build India&apos;s trusted IPO Market Intelligence Platform.</p>
          </div>
        </section>

        <section aria-labelledby="philosophy">
          <SectionHeading eyebrow="Philosophy" title="Our Core Philosophy" id="philosophy" />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PHILOSOPHY.map(([icon, title, text]) => (
              <li key={title} className="rounded-2xl border border-slate-700/60 bg-slate-900 p-5 transition hover:-translate-y-0.5 hover:border-emerald-500/40">
                <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xl">{icon}</span>
                <h3 className="mt-4 font-black">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="promise" className="rounded-3xl border border-emerald-500/30 bg-emerald-500/5 p-6 text-center sm:p-10">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-400">Our Promise</p>
          <h2 id="promise" className="mt-2 text-2xl font-black tracking-tight sm:text-4xl">Better Information. Better Understanding.</h2>
          <p className="mx-auto mt-4 max-w-3xl leading-7 text-slate-300">IPOWEB aims to help investors understand IPO fundamentals, company financials, valuations and market activity through a unified market intelligence platform.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/about-us" className="rounded-lg border border-slate-600 px-4 py-2 text-sm font-bold hover:border-emerald-400 hover:text-emerald-400">About IPOWEB</Link>
            <Link href="/upcoming-ipo" className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-black text-slate-950 hover:bg-emerald-400">Explore Upcoming IPOs</Link>
          </div>
        </section>
      </div>

      <DashboardFooter />
    </main>
  );
}
