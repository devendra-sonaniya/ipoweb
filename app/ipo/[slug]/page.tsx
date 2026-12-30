import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { DashboardFooter } from "@/app/components/DashboardChrome";
import { formatIPODate } from "@/lib/formatIPODate";
import { getIPOStatus } from "@/lib/allotmentButtonState";
import { deriveGMPMetrics } from "@/lib/homepageIPO";
import { getIPOBySlug, getIPOsCollection } from "@/lib/ipoRepository";
import { StructuredData } from "@/lib/seo";
import type { FieldEvidence } from "@/lib/ipoEngineValidation";
import FinancialChart from "./FinancialChart";
import IPODetailHeader from "./IPODetailHeader";
import { IPONews } from "./IPONews";
import { IPOWebStory } from "@/app/components/WebStoryCard";
import { webStoriesForIpo } from "@/lib/webStories";
import { getPublishedStories } from "@/lib/webStoryStore/publicStories";
import { getPublishedNewsForIpo } from "@/lib/marketNews/repository";

type GMPHistoryItem = { date: string; value: string };
type IPO = Record<string, unknown> & {
  dataSources?: Record<string, FieldEvidence>;
  name: string; type?: string; status?: string; priceBand?: string; gmp?: string;
  subscription?: string; openDate?: string; closeDate?: string; allotmentDate?: string;
  listingDate?: string; refundDate?: string; dematCreditDate?: string; lotSize?: string;
  minimumInvestment?: string; faceValue?: string; qibSubscription?: string;
  niiSubscription?: string; retailSubscription?: string; employeeSubscription?: string;
  shareholderSubscription?: string; issueSize?: string; exchange?: string;
  listingExchange?: string; registrar?: string; drhpLink?: string; rhpLink?: string;
  issueType?: string; freshIssue?: string; offerForSale?: string; leadManagers?: string;
  marketMaker?: string; prePromoterHolding?: string; postPromoterHolding?: string;
  revenueFY2024?: string; revenueFY2025?: string; revenueFY2026?: string;
  profitFY2024?: string; profitFY2025?: string; profitFY2026?: string;
  totalAssetsFY2024?: string; totalAssetsFY2025?: string; totalAssetsFY2026?: string;
  marketCapPostIPO?: string; bookValue?: string; eps?: string; dilutedEPS?: string;
  peRatio?: string; pbRatio?: string; industryPE?: string; roe?: string; roce?: string;
  ronw?: string; patMargin?: string; ebitdaMargin?: string; debtToEquity?: string;
  valuation?: string; qibReservation?: string; niiReservation?: string;
  retailReservation?: string; employeeReservation?: string; shareholderReservation?: string;
  retailMinLot?: string; retailMinShares?: string; retailMinAmount?: string;
  retailMaxLot?: string; retailMaxShares?: string; retailMaxAmount?: string;
  sHniLot?: string; sHniShares?: string; sHniAmount?: string; bHniLot?: string;
  bHniShares?: string; bHniAmount?: string; anchorAllocation?: string;
  anchorDetails?: string; overview?: string; companyOverview?: string;
  businessModel?: string; objectsOfIssue?: string; strengths?: string; risks?: string;
  lastUpdated?: string; gmpHistory?: GMPHistoryItem[]; peer1Name?: string;
  peer1Revenue?: string; peer1PAT?: string; peer1EPS?: string; peer1PE?: string;
  peer1ROE?: string; peer1RONW?: string; peer1DebtEquity?: string; peer2Name?: string;
  peer2Revenue?: string; peer2PAT?: string; peer2EPS?: string; peer2PE?: string;
  peer2ROE?: string; peer2RONW?: string; peer2DebtEquity?: string; peer3Name?: string;
  peer3Revenue?: string; peer3PAT?: string; peer3EPS?: string; peer3PE?: string;
  peer3ROE?: string; peer3RONW?: string; peer3DebtEquity?: string;
};
type RelatedIPO = { name: string; slug: string };

function hasValue(value?: string) {
  const normalized = value?.trim().toLowerCase();
  return Boolean(normalized && !["-", "--", "n/a", "na", "not available"].includes(normalized));
}

function numberFrom(value?: string) {
  const number = Number(value?.replace(/[^\d.-]/g, ""));
  return Number.isFinite(number) ? number : 0;
}

function upperPrice(value?: string) {
  const numbers = value?.match(/\d+(?:\.\d+)?/g);
  return numbers?.length ? Number(numbers.at(-1)) || 0 : 0;
}

function percent(value: number) {
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
}

function DetailRows({ rows }: { rows: Array<[string, string | undefined]> }) {
  const visible = rows.filter(([, value]) => hasValue(value));
  return <dl className="divide-y divide-slate-800 overflow-hidden rounded-2xl border border-slate-800">{visible.map(([label, value]) => <div key={label} className="grid grid-cols-[minmax(140px,1fr)_2fr] gap-4 px-5 py-4 max-sm:grid-cols-1 max-sm:gap-1"><dt className="font-semibold text-slate-400">{label}</dt><dd className="break-words font-bold">{value}</dd></div>)}</dl>;
}

function SubscriptionRows({ rows }: { rows: Array<[string, string | undefined]> }) {
  return <dl className="divide-y divide-slate-800 overflow-hidden rounded-2xl border border-slate-800">{rows.map(([label, value]) => <div key={label} className="grid grid-cols-[minmax(140px,1fr)_2fr] gap-4 px-5 py-4 max-sm:grid-cols-1 max-sm:gap-1"><dt className="font-semibold text-slate-400">{label}</dt><dd className="break-words font-bold">{hasValue(value) ? value : "--"}</dd></div>)}</dl>;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="mt-8 rounded-3xl border border-slate-800 bg-slate-950 p-7 max-sm:rounded-2xl max-sm:p-4"><h2 className="mb-5 text-3xl font-black text-green-400 max-sm:text-2xl">{title}</h2>{children}</section>;
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl border border-slate-800 bg-slate-950 p-5"><p className="text-xs font-black uppercase tracking-wide text-slate-500">{label}</p><p className="mt-2 break-words text-2xl font-black text-green-400">{value}</p></div>;
}

function DataTable({ headings, rows, minWidth = "600px" }: { headings: string[]; rows: Array<Array<string | undefined>>; minWidth?: string }) {
  return <div data-ipo-table-container className="mobile-table-scroll mt-5 overflow-x-auto"><table className="w-full" style={{ minWidth }}><thead><tr className="border-b border-slate-700">{headings.map((heading) => <th key={heading} scope="col" className="px-4 py-3 text-left text-slate-300">{heading}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={`${row[0]}-${rowIndex}`} className="border-b border-slate-800">{row.map((value, index) => index === 0 ? <th key={index} scope="row" className="px-4 py-4 text-left">{value}</th> : <td key={index} className="px-4 py-4">{hasValue(value) ? value : "--"}</td>)}</tr>)}</tbody></table></div>;
}

export default async function IPOPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const lookup = await getIPOBySlug(slug);
  if (!lookup) notFound();
  if (lookup.shouldRedirect) permanentRedirect(`/ipo/${lookup.canonicalSlug}`);

  const ipo = lookup.ipo as unknown as IPO;
  const type = hasValue(ipo.type) ? ipo.type! : "IPO";
  const status = getIPOStatus(ipo);
  const history = Array.isArray(ipo.gmpHistory) ? ipo.gmpHistory.filter((item) => hasValue(item.date) && hasValue(item.value)) : [];
  const { currentGMP } = deriveGMPMetrics(ipo);
  const latestGMP = numberFrom(currentGMP);
  const hasGMP = history.length > 0 || hasValue(ipo.gmp);
  const price = upperPrice(ipo.priceBand);
  const estimatedPrice = price + latestGMP;
  const estimatedGain = price ? latestGMP / price * 100 : 0;
  const maxGMP = Math.max(...history.map((item) => Math.abs(numberFrom(item.value))), 1);

  const subscriptions: Array<[string, string | undefined]> = [["QIB", ipo.qibSubscription], ["NII / HNI", ipo.niiSubscription], ["Retail", ipo.retailSubscription], ["Employee", ipo.employeeSubscription], ["Total Subscription", ipo.subscription]];
  const reservations: Array<[string, string | undefined]> = [["QIB", ipo.qibReservation], ["NII / HNI", ipo.niiReservation], ["Retail", ipo.retailReservation], ["Employee", ipo.employeeReservation], ["Shareholder", ipo.shareholderReservation]];
  const valuations: Array<[string, string | undefined]> = [["Market Cap (Post IPO)", ipo.marketCapPostIPO], ["EPS", ipo.eps], ["Diluted EPS", ipo.dilutedEPS], ["P/E Ratio", ipo.peRatio], ["Price to Book Value", ipo.pbRatio], ["Industry P/E", ipo.industryPE], ["Book Value", ipo.bookValue], ["ROE", ipo.roe], ["ROCE", ipo.roce], ["RONW", ipo.ronw], ["Debt / Equity", ipo.debtToEquity], ["PAT Margin", ipo.patMargin], ["EBITDA Margin", ipo.ebitdaMargin], ["Valuation", ipo.valuation]];
  const financials = [["Revenue", ipo.revenueFY2024, ipo.revenueFY2025, ipo.revenueFY2026], ["Net Profit", ipo.profitFY2024, ipo.profitFY2025, ipo.profitFY2026], ["Total Assets", ipo.totalAssetsFY2024, ipo.totalAssetsFY2025, ipo.totalAssetsFY2026]].filter((row) => row.slice(1).some(hasValue));
  const lots = [["Retail Minimum", ipo.retailMinLot, ipo.retailMinShares, ipo.retailMinAmount], ["Retail Maximum", ipo.retailMaxLot, ipo.retailMaxShares, ipo.retailMaxAmount], ["Small HNI", ipo.sHniLot, ipo.sHniShares, ipo.sHniAmount], ["Big HNI", ipo.bHniLot, ipo.bHniShares, ipo.bHniAmount]].filter((row) => row.slice(1).some(hasValue));
  const peers = [[ipo.peer1Name, ipo.peer1Revenue, ipo.peer1PAT, ipo.peer1EPS, ipo.peer1PE, ipo.peer1ROE, ipo.peer1RONW, ipo.peer1DebtEquity], [ipo.peer2Name, ipo.peer2Revenue, ipo.peer2PAT, ipo.peer2EPS, ipo.peer2PE, ipo.peer2ROE, ipo.peer2RONW, ipo.peer2DebtEquity], [ipo.peer3Name, ipo.peer3Revenue, ipo.peer3PAT, ipo.peer3EPS, ipo.peer3PE, ipo.peer3ROE, ipo.peer3RONW, ipo.peer3DebtEquity]].filter(([name]) => hasValue(name));
  const narratives = [[`${ipo.name} Company Overview`, ipo.companyOverview || ipo.overview], [`${ipo.name} Business Model`, ipo.businessModel], [`${ipo.name} Objects of the Issue`, ipo.objectsOfIssue], [`${ipo.name} Strengths`, ipo.strengths], [`${ipo.name} Risks`, ipo.risks]].filter(([, content]) => hasValue(content));
  const faqs = [
    hasValue(ipo.priceBand) ? { question: `What is the ${ipo.name} IPO price band?`, answer: `The ${ipo.name} IPO price band is ${ipo.priceBand}.` } : null,
    hasGMP ? { question: `What is the latest ${ipo.name} IPO GMP?`, answer: `The latest available ${ipo.name} IPO GMP in the IPOWEB database is ₹${latestGMP}. GMP is unofficial and does not guarantee a listing gain.` } : null,
    hasValue(ipo.openDate) && hasValue(ipo.closeDate) ? { question: `When does the ${ipo.name} IPO open and close?`, answer: `The ${ipo.name} IPO opens on ${formatIPODate(ipo.openDate)} and closes on ${formatIPODate(ipo.closeDate)}.` } : null,
    hasValue(ipo.allotmentDate) ? { question: `When is the ${ipo.name} IPO allotment date?`, answer: `The ${ipo.name} IPO allotment date is ${formatIPODate(ipo.allotmentDate)}.` } : null,
    hasValue(ipo.listingDate) ? { question: `When is the ${ipo.name} IPO listing date?`, answer: `The ${ipo.name} IPO listing date is ${formatIPODate(ipo.listingDate)}.` } : null,
    hasValue(ipo.subscription) ? { question: `What is the ${ipo.name} IPO subscription?`, answer: `The latest total subscription available for the ${ipo.name} IPO is ${ipo.subscription}.` } : null,
  ].filter((faq): faq is { question: string; answer: string } => Boolean(faq));

  let related: RelatedIPO[] = [];
  try {
    const collection = await getIPOsCollection();
    related = await collection.find({ _id: { $ne: lookup.ipo._id }, type: ipo.type, slug: { $type: "string", $ne: "" } }, { projection: { _id: 0, name: 1, slug: 1 } }).sort({ updatedAt: -1, _id: -1 }).limit(4).toArray() as RelatedIPO[];
  } catch (error) {
    console.error("Unable to load related IPOs.", error);
  }

  // Published Market News linked to this IPO in the News Admin (drafts never match). Failure hides the section only.
  const ipoNews = await getPublishedNewsForIpo(String(lookup.ipo._id), 5).catch((error) => { console.error("Unable to load IPO news.", error); return []; });

  const faqSchema = faqs.length ? { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs.map((faq) => ({ "@type": "Question", name: faq.question, acceptedAnswer: { "@type": "Answer", text: faq.answer } })) } : null;
  const date = (value?: string) => hasValue(value) ? formatIPODate(value) : undefined;
  const typeStyle = type.toUpperCase().includes("MAINBOARD") ? "border-sky-500/30 bg-sky-500/15 text-sky-400" : "border-yellow-500/30 bg-yellow-500/15 text-yellow-300";
  const statusStyle = status === "OPEN" ? "border-green-500/30 bg-green-500/15 text-green-400" : status === "LISTED" ? "border-blue-500/30 bg-blue-500/15 text-blue-300" : status === "CLOSED" ? "border-red-500/30 bg-red-500/15 text-red-400" : "border-yellow-500/30 bg-yellow-500/15 text-yellow-300";

  return <main className="min-h-screen bg-slate-950 text-white">
    {faqSchema ? <StructuredData data={faqSchema} /> : null}<IPODetailHeader />
    <div className="mx-auto max-w-7xl px-6 py-12 max-sm:px-4 max-sm:py-8"><article className="rounded-3xl border border-slate-800 bg-slate-900 p-8 max-sm:rounded-2xl max-sm:p-4">
      <header><div className="flex flex-wrap items-center justify-between gap-4"><h1 className="min-w-0 flex-1 break-words text-5xl font-black leading-tight text-green-400 max-md:text-4xl max-sm:text-3xl">{ipo.name} IPO</h1><div className="flex gap-2"><span className={`rounded-full border px-3 py-2 text-xs font-black ${typeStyle}`}>{type}</span><span className={`rounded-full border px-3 py-2 text-xs font-black ${statusStyle}`}>{status}</span></div></div><p className="mt-5 max-w-4xl leading-7 text-slate-300">{ipo.name} is a {type} IPO with a current status of {status}.{hasValue(ipo.priceBand) ? ` The price band is ${ipo.priceBand}.` : ""}{hasValue(ipo.openDate) && hasValue(ipo.closeDate) ? ` The issue opens on ${formatIPODate(ipo.openDate)} and closes on ${formatIPODate(ipo.closeDate)}.` : ""}{hasValue(ipo.listingDate) ? ` The listing date is ${formatIPODate(ipo.listingDate)}.` : ""}</p><div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{hasValue(ipo.priceBand) ? <SummaryCard label="Price Band" value={ipo.priceBand!} /> : null}{hasGMP ? <SummaryCard label="Unofficial GMP" value={`₹${latestGMP}`} /> : null}{hasValue(ipo.lotSize) ? <SummaryCard label="Lot Size" value={`${ipo.lotSize} shares`} /> : null}{hasValue(ipo.minimumInvestment) ? <SummaryCard label="Minimum Investment" value={`₹${ipo.minimumInvestment}`} /> : null}</div></header>

      {hasGMP ? <Section title={`${ipo.name} IPO GMP`}><p className="max-w-4xl leading-7 text-slate-300">The latest available GMP is ₹{latestGMP}. Grey Market Premium is unofficial, may change frequently and does not guarantee the listing price, listing gains or investment returns.</p>{price ? <div className="mt-5 grid gap-4 sm:grid-cols-2"><SummaryCard label="Estimated Listing Price" value={`₹${estimatedPrice.toFixed(2)}`} /><SummaryCard label="Estimated Gain" value={percent(estimatedGain)} /></div> : null}{history.length ? <><h3 className="mt-8 text-xl font-black">{ipo.name} IPO GMP History</h3><div className="mt-4 flex h-72 items-end gap-3 overflow-x-auto rounded-2xl bg-slate-900 p-5">{history.map((item, index) => <div key={`${item.date}-${index}`} className="flex h-full min-w-20 flex-1 flex-col justify-end"><p className="mb-2 text-center font-black text-green-400">{item.value}</p><div className="w-full rounded-t-xl bg-green-500" style={{ height: `${Math.max(Math.abs(numberFrom(item.value)) / maxGMP * 100, 8)}%` }} /><p className="mt-3 text-center text-xs text-slate-500">{formatIPODate(item.date)}</p></div>)}</div></> : null}</Section> : null}
      <Section title={`${ipo.name} IPO Details`}><DetailRows rows={[["IPO Type", type], ["Status", status], ["Price Band", ipo.priceBand], ["Issue Size", ipo.issueSize], ["Issue Type", ipo.issueType], ["Fresh Issue", ipo.freshIssue], ["Offer for Sale", ipo.offerForSale], ["Face Value", ipo.faceValue], ["Lot Size", ipo.lotSize], ["Minimum Investment", ipo.minimumInvestment], ["Exchange", ipo.listingExchange || ipo.exchange], ["Registrar", ipo.registrar], ["Lead Managers", ipo.leadManagers], ["Market Maker", ipo.marketMaker]]} />{hasValue(ipo.drhpLink) || hasValue(ipo.rhpLink) ? <div className="mt-5 flex gap-3">{hasValue(ipo.drhpLink) ? <a href={ipo.drhpLink} target="_blank" rel="noopener noreferrer" className="font-bold text-green-400">View DRHP</a> : null}{hasValue(ipo.rhpLink) ? <a href={ipo.rhpLink} target="_blank" rel="noopener noreferrer" className="font-bold text-green-400">View RHP</a> : null}</div> : null}</Section>
      {[ipo.openDate, ipo.closeDate, ipo.allotmentDate, ipo.refundDate, ipo.dematCreditDate, ipo.listingDate].some(hasValue) ? <Section title={`${ipo.name} IPO Dates`}><DetailRows rows={[["Open Date", date(ipo.openDate)], ["Close Date", date(ipo.closeDate)], ["Allotment Date", date(ipo.allotmentDate)], ["Refund Date", date(ipo.refundDate)], ["Demat Credit Date", date(ipo.dematCreditDate)], ["Listing Date", date(ipo.listingDate)]]} /></Section> : null}
      <Section title={`${ipo.name} IPO Subscription`}>{ipo.subscriptionScope === "NSE_ONLY" ? <p className="mb-4 text-sm text-slate-400">Total reflects NSE bids only, not consolidated NSE/BSE demand. Category figures, where present, may have a different update time.</p> : null}<SubscriptionRows rows={subscriptions} /></Section>
      {ipo.dataSources && Object.values(ipo.dataSources).some((source) => source.kind === "AI_ANALYSIS") ? <p className="mt-6 rounded-xl border border-slate-700 p-4 text-sm text-slate-300">Admin-reviewed AI analysis: {Object.entries(ipo.dataSources).filter(([, source]) => source.kind === "AI_ANALYSIS").map(([field]) => field).join(", ")}. These sections contain interpretations of source material, not statements issued by NSE or BSE.</p> : null}
      {financials.length ? <Section title={`${ipo.name} IPO Financials`}><FinancialChart revenueFY2024={ipo.revenueFY2024 || ""} revenueFY2025={ipo.revenueFY2025 || ""} revenueFY2026={ipo.revenueFY2026 || ""} profitFY2024={ipo.profitFY2024 || ""} profitFY2025={ipo.profitFY2025 || ""} profitFY2026={ipo.profitFY2026 || ""} totalAssetsFY2024={ipo.totalAssetsFY2024} totalAssetsFY2025={ipo.totalAssetsFY2025} totalAssetsFY2026={ipo.totalAssetsFY2026} /><DataTable headings={["Particulars", "FY2024", "FY2025", "FY2026"]} rows={financials} /></Section> : null}
      {valuations.some(([, value]) => hasValue(value)) ? <Section title={`${ipo.name} IPO Valuation`}><DetailRows rows={valuations} /></Section> : null}
      {peers.length ? <Section title={`${ipo.name} Peer Comparison`}><DataTable headings={["Peer", "Revenue", "PAT", "EPS", "P/E", "ROE", "RONW", "Debt / Equity"]} rows={peers} minWidth="850px" /></Section> : null}
      {lots.length ? <Section title={`${ipo.name} IPO Market Lot`}><DataTable headings={["Category", "Lots", "Shares", "Investment"]} rows={lots} /></Section> : null}
      {reservations.some(([, value]) => hasValue(value)) ? <Section title={`${ipo.name} IPO Reservation`}><DetailRows rows={reservations} /></Section> : null}
      {[ipo.prePromoterHolding, ipo.postPromoterHolding, ipo.anchorAllocation, ipo.anchorDetails].some(hasValue) ? <Section title={`${ipo.name} Promoter Holding and Anchor Allocation`}><DetailRows rows={[["Pre-IPO Promoter Holding", ipo.prePromoterHolding], ["Post-IPO Promoter Holding", ipo.postPromoterHolding], ["Anchor Allocation", ipo.anchorAllocation], ["Anchor Details", ipo.anchorDetails]]} /></Section> : null}
      {narratives.length ? <div className="mt-8 grid gap-5 md:grid-cols-2">{narratives.map(([title, content]) => <section key={title} className="rounded-2xl border border-slate-800 bg-slate-950 p-7"><h2 className="text-2xl font-black text-green-400">{title}</h2><p className="mt-4 whitespace-pre-line leading-7 text-slate-300">{content}</p></section>)}</div> : null}
      <IPOWebStory ipoName={ipo.name} stories={webStoriesForIpo(String(lookup.ipo._id), await getPublishedStories())} />
      <IPONews ipoName={ipo.name} items={ipoNews} />
      {faqs.length ? <Section title={`${ipo.name} Frequently Asked Questions`}><div className="space-y-3">{faqs.map((faq) => <details key={faq.question} className="rounded-2xl border border-slate-800 bg-slate-900 p-5"><summary className="cursor-pointer font-black">{faq.question}</summary><p className="mt-3 leading-7 text-slate-300">{faq.answer}</p></details>)}</div></Section> : null}
      <nav className="mt-8 rounded-3xl border border-slate-800 bg-slate-950 p-7 max-sm:p-4" aria-label="Related IPO information"><h2 className="text-2xl font-black text-green-400">Explore more IPO information</h2><div className="mt-5 flex flex-wrap gap-3">{[["Latest IPO GMP", "/ipo-gmp"], ["Current IPOs", "/current-ipo"], ["Upcoming IPOs", "/upcoming-ipo"], ["IPO Allotment Status", "/ipo-allotment-status"], ["IPO Subscription", "/ipo-subscription"], ["Listed IPOs", "/ipo-listing"], [type.toUpperCase().includes("SME") ? "SME IPOs" : "Mainboard IPOs", type.toUpperCase().includes("SME") ? "/sme-ipo" : "/mainboard-ipo"]].map(([label, href]) => <Link key={href} href={href} className="rounded-lg border border-slate-700 px-4 py-2 font-bold hover:border-green-400 hover:text-green-400">{label}</Link>)}</div>{related.length ? <div className="mt-6"><h3 className="font-black">Related {type} IPOs</h3><div className="mt-3 flex flex-wrap gap-4">{related.map((item) => <Link key={item.slug} href={`/ipo/${item.slug}`} className="font-bold text-green-400 hover:underline">{item.name} IPO</Link>)}</div></div> : null}</nav>
    </article></div><DashboardFooter />
  </main>;
}
