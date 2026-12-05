import Link from "next/link";
import { connection } from "next/server";
import { DashboardFooter, DashboardHeader } from "@/app/components/DashboardChrome";
import { formatIPODate } from "@/lib/formatIPODate";
import { getIPOsCollection } from "@/lib/ipoRepository";
import { selectCurrentGMPIPOs } from "@/lib/ipoGmpSelection";
import { deriveGMPMetrics } from "@/lib/homepageIPO";
import { StructuredData } from "@/lib/seo";
import IPOGMPTable from "./IPOGMPTable";

type GMPHistoryItem = { date: string; value: string };
type IPO = {
  name: string;
  slug?: string;
  type?: string;
  priceBand?: string;
  gmp?: string;
  listingGain?: string;
  openDate?: string;
  closeDate?: string;
  listingDate?: string;
  status?: string;
  lastUpdated?: string;
  qibSubscription?: string;
  niiSubscription?: string;
  retailSubscription?: string;
  employeeSubscription?: string;
  shareholderSubscription?: string;
  gmpHistory?: GMPHistoryItem[];
};

const faqs = [
  { question: "What is IPO GMP?", answer: "IPO GMP, or Grey Market Premium, is the unofficial premium or discount at which IPO shares are discussed outside the stock exchanges before listing." },
  { question: "How is IPO GMP calculated?", answer: "GMP is not calculated by an exchange. It emerges from unofficial grey-market demand and supply reported by market participants." },
  { question: "What does a positive IPO GMP mean?", answer: "A positive GMP indicates that grey-market participants are discussing the shares above the IPO issue price. It is only a sentiment indicator." },
  { question: "Does IPO GMP guarantee listing gains?", answer: "No. GMP can change quickly and does not guarantee the listing price, a listing gain, or any investment return." },
  { question: "Where can I check IPO GMP today?", answer: "You can check the latest available IPO GMP, price bands, dates and related IPO data on this IPOWEB page." },
  { question: "Is IPO GMP official?", answer: "No. IPO GMP is an unofficial, unregulated market indicator and is not a price published by NSE, BSE or SEBI." },
  { question: "Can IPO GMP change before listing?", answer: "Yes. GMP may change frequently before listing as demand, subscription data, company news and broader market conditions change." },
] as const;

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map(({ question, answer }) => ({
    "@type": "Question",
    name: question,
    acceptedAnswer: { "@type": "Answer", text: answer },
  })),
};

function ipoPath(ipo: IPO) {
  const slug = ipo.slug || ipo.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `/ipo/${slug}`;
}

function hasValue(value?: string) {
  const normalized = value?.trim().toLowerCase();
  return Boolean(normalized && normalized !== "-" && normalized !== "--" && normalized !== "n/a");
}

async function getIPOs(): Promise<IPO[]> {
  await connection();
  try {
    const collection = await getIPOsCollection();
    return await collection.find({}, { projection: {
      _id: 0, name: 1, slug: 1, type: 1, priceBand: 1, gmp: 1,
      listingGain: 1, openDate: 1, closeDate: 1, listingDate: 1, status: 1,
      qibSubscription: 1, niiSubscription: 1, retailSubscription: 1,
      employeeSubscription: 1, shareholderSubscription: 1, gmpHistory: 1, lastUpdated: 1,
    } }).sort({ _id: -1 }).toArray() as IPO[];
  } catch (error) {
    console.error("Unable to load IPO GMP data.", error);
    return [];
  }
}

export default async function IPOGMPPage() {
  const ipos = (await getIPOs()).map((ipo) => {
    const metrics = deriveGMPMetrics(ipo);
    return { ...ipo, gmp: metrics.currentGMP, listingGain: metrics.estimatedGain };
  });
  const currentEntries = selectCurrentGMPIPOs(ipos);
  const currentIPOs = currentEntries.map(({ ipo }) => ipo);
  const upcoming = currentEntries.filter(({ status }) => status === "UPCOMING").map(({ ipo }) => ipo).slice(0, 6);
  const withHistory = currentIPOs.filter((ipo) => Array.isArray(ipo.gmpHistory) && ipo.gmpHistory.length > 0);
  const withSubscriptions = currentIPOs.filter((ipo) => [ipo.qibSubscription, ipo.niiSubscription, ipo.retailSubscription, ipo.employeeSubscription, ipo.shareholderSubscription].some(hasValue));

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <StructuredData data={faqSchema} />
      <DashboardHeader ipos={currentIPOs} />

      <div className="mx-auto max-w-[1200px] px-5 py-12 max-sm:px-4 max-sm:py-8">
        <header className="rounded-3xl border border-green-500/20 bg-gradient-to-br from-slate-900 to-green-950/30 p-8 shadow-2xl max-sm:p-5">
          <p className="text-xs font-black uppercase tracking-[0.22em] text-green-400">Live IPO intelligence</p>
          <h1 className="mt-3 max-w-4xl text-4xl font-black leading-tight max-sm:text-3xl">IPO GMP Today – Latest IPO Grey Market Premium</h1>
          <p className="mt-4 max-w-3xl leading-7 text-slate-300">IPOWEB brings together the latest available IPO GMP, price band, estimated listing gain, subscription figures and important IPO dates. GMP is an unofficial indicator, not a promise of returns.</p>
        </header>

        <IPOGMPTable ipos={ipos} />

        <section className="mt-12 grid gap-5 md:grid-cols-2">
          <article className="rounded-2xl border border-slate-800 bg-slate-900 p-6"><h2 className="text-2xl font-black">What is IPO GMP?</h2><p className="mt-3 leading-7 text-slate-300">Grey Market Premium is the unofficial premium or discount at which an IPO’s shares are discussed outside recognised stock exchanges before listing. It can offer a rough view of market sentiment, but it is not an official traded price.</p></article>
          <article className="rounded-2xl border border-slate-800 bg-slate-900 p-6"><h2 className="text-2xl font-black">How to Read IPO GMP?</h2><ul className="mt-3 space-y-2 leading-7 text-slate-300"><li>• GMP is an unofficial market indicator.</li><li>• It is not an official exchange price.</li><li>• GMP can change frequently.</li><li>• GMP does not guarantee listing gains.</li></ul></article>
        </section>

        {withHistory.length > 0 && <section className="mt-12" aria-labelledby="history-heading"><h2 id="history-heading" className="text-2xl font-black">IPO GMP History</h2><p className="mt-2 text-slate-400">Recorded GMP updates available in the IPOWEB dataset.</p><div className="mt-5 grid items-start gap-3 md:grid-cols-2 lg:grid-cols-3">{withHistory.map((ipo) => <article key={ipo.slug || ipo.name} className="rounded-2xl border border-slate-800 bg-slate-900 p-3"><h3 className="font-black"><Link href={ipoPath(ipo)} className="hover:text-green-400">{ipo.name}</Link></h3><div data-ipo-table-container className="mt-3 overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-xs uppercase text-slate-500"><tr><th scope="col" className="pb-2">Date</th><th scope="col" className="pb-2 text-right">GMP</th></tr></thead><tbody>{ipo.gmpHistory!.map((item, index) => <tr key={`${item.date}-${index}`} className="border-t border-slate-800"><td className="py-1.5">{formatIPODate(item.date, item.date)}</td><td className="py-1.5 text-right font-black text-green-400">{item.value}</td></tr>)}</tbody></table></div></article>)}</div></section>}

        {withSubscriptions.length > 0 && <section className="mt-12" aria-labelledby="subscription-heading"><h2 id="subscription-heading" className="text-2xl font-black">IPO Subscription</h2><div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{withSubscriptions.map((ipo) => { const categories = [["QIB", ipo.qibSubscription], ["NII", ipo.niiSubscription], ["Retail", ipo.retailSubscription], ["Employee", ipo.employeeSubscription], ["Shareholder", ipo.shareholderSubscription]].filter((entry) => hasValue(entry[1])); return <article key={ipo.slug || ipo.name} className="rounded-2xl border border-slate-800 bg-slate-900 p-5"><h3 className="font-black"><Link href={ipoPath(ipo)} className="hover:text-green-400">{ipo.name}</Link></h3><dl className="mt-4 grid grid-cols-2 gap-2">{categories.map(([label, value]) => <div key={label} className="rounded-xl bg-slate-950 p-3"><dt className="text-[10px] font-black uppercase text-slate-500">{label}</dt><dd className="mt-1 font-black text-green-400">{value}</dd></div>)}</dl></article>; })}</div></section>}

        {upcoming.length > 0 && <section className="mt-12" aria-labelledby="upcoming-heading"><div className="flex items-center justify-between gap-4"><h2 id="upcoming-heading" className="text-2xl font-black">Upcoming IPO GMP</h2><Link href="/upcoming-ipo" className="text-sm font-black text-green-400 hover:text-green-300">View all upcoming IPOs →</Link></div><div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{upcoming.map((ipo) => <Link key={ipo.slug || ipo.name} href={ipoPath(ipo)} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 transition hover:-translate-y-0.5 hover:border-green-500/40"><h3 className="font-black">{ipo.name}</h3><div className="mt-4 flex justify-between text-sm text-slate-400"><span>GMP <strong className="text-green-400">{ipo.gmp || "--"}</strong></span><span>{formatIPODate(ipo.openDate, "Date TBA")}</span></div></Link>)}</div></section>}

        <nav className="mt-12" aria-label="Explore IPO information"><h2 className="text-2xl font-black">Explore IPOWEB</h2><div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[["Mainboard IPO", "/mainboard-ipo"], ["SME IPO", "/sme-ipo"], ["Upcoming IPO", "/upcoming-ipo"], ["IPO Details", "/"]].map(([label, href]) => <Link key={label} href={href} className="rounded-2xl border border-slate-800 bg-slate-900 p-5 font-black transition hover:border-green-500/40 hover:text-green-400">{label}<span className="float-right" aria-hidden="true">→</span></Link>)}</div></nav>

        <section className="mt-12" aria-labelledby="faq-heading"><h2 id="faq-heading" className="text-2xl font-black">IPO GMP FAQs</h2><div className="mt-5 space-y-3">{faqs.map(({ question, answer }) => <details key={question} className="group rounded-2xl border border-slate-800 bg-slate-900 p-5"><summary className="cursor-pointer list-none font-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-400">{question}<span className="float-right text-green-400 group-open:rotate-45" aria-hidden="true">+</span></summary><p className="mt-3 max-w-4xl leading-7 text-slate-300">{answer}</p></details>)}</div></section>

        <aside className="mt-12 rounded-2xl border border-yellow-500/30 bg-yellow-500/10 p-6" aria-label="IPO GMP disclaimer"><h2 className="font-black text-yellow-300">Important disclaimer</h2><p className="mt-2 leading-7 text-slate-300">IPO GMP is an unofficial market indicator and should not be considered a guarantee of listing gains or investment returns. Investors should independently evaluate the IPO and consult a qualified financial advisor where appropriate.</p></aside>
      </div>
      <DashboardFooter />
    </main>
  );
}
