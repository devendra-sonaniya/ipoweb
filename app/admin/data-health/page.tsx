import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { buildHealthReport, type HealthItem, type HealthReport, type HealthSource } from "@/lib/ipoDataHealth";
import { getIPOsCollection } from "@/lib/ipoRepository";
import { adminNewsForSeoQuality, getPublishedNewsForSitemap } from "@/lib/marketNews/repository";
import { buildNewsSeoReport, type NewsSeoReport } from "@/lib/marketNews/seoQuality";
import { absoluteUrl, SITE_NAME, SITE_URL } from "@/lib/seo";

export const metadata = { title: "IPO Data Health | IPOWEB Admin", robots: { index: false, follow: false } };

const SECTIONS: { key: keyof HealthReport; title: string; help: string }[] = [
  { key: "missingListingPrice", title: "Listed IPOs missing listing price", help: "The listing date has passed but no listing price is recorded. The public Listed IPO page shows “Listing Price Awaited”. Enter the official NSE/BSE listing price in the IPO form." },
  { key: "priceEqualsIssue", title: "Listing price equals issue price", help: "The recorded listing price is exactly the upper price band. This can be genuine, but is often a placeholder. Verify against the exchange listing data; nothing is changed automatically." },
  { key: "incompleteListingDate", title: "Incomplete listing dates", help: "Bidding has closed (or a listing price exists) but the listing date is empty or not a recognisable date." },
  { key: "listingDateWithoutYear", title: "Listing dates missing the year", help: "Dates like “05 Oct” cannot be placed in a year, so they are excluded from year filters and archives. Add the year in the IPO form." },
  { key: "staleStatus", title: "Stored status differs from the IPO dates", help: "Public pages derive the status from the dates; the stored status field is out of date (the subscription cron still reads it)." },
];

async function loadReport(): Promise<{ report: HealthReport; total: number } | null> {
  try {
    const collection = await getIPOsCollection();
    const ipos = (await collection
      .find({}, { projection: { _id: 0, name: 1, slug: 1, type: 1, status: 1, priceBand: 1, openDate: 1, closeDate: 1, listingDate: 1, listingPrice: 1, updatedAt: 1 } })
      .toArray()) as unknown as HealthSource[];
    const todayISO = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    return { report: buildHealthReport(ipos, new Date(`${todayISO}T00:00:00`)), total: ipos.length };
  } catch {
    return null;
  }
}

const NEWS_SECTIONS: { key: keyof NewsSeoReport; title: string; help: string }[] = [
  { key: "duplicateTitles", title: "Duplicate SEO titles", help: "Published articles that would show the same title in search results." },
  { key: "duplicateSlugs", title: "Duplicate slugs", help: "More than one article uses the same URL slug." },
  { key: "missingDescription", title: "Missing meta descriptions", help: "No SEO description and no summary to generate one from." },
  { key: "missingImageAlt", title: "Missing image alt text", help: "The featured image has no alt text." },
  { key: "invalidCanonical", title: "Invalid canonical URLs", help: "The slug cannot form a valid canonical URL." },
  { key: "invalidJsonLd", title: "Invalid NewsArticle structured data", help: "Required NewsArticle properties are missing or malformed." },
  { key: "draftsInSitemap", title: "Unpublished articles in the sitemap", help: "The sitemap lists an article that is not published." },
  { key: "missingStoredSeo", title: "Published articles without stored SEO", help: "SEO is generated when the page is displayed. Re-publishing stores it (no change is made from here)." },
  { key: "lengthOutsideTarget", title: "Title or description outside the target length", help: "Search title 50–60 characters and description 140–160 characters are recommended." },
];

async function loadNewsReport(): Promise<{ report: NewsSeoReport; total: number; published: number } | null> {
  try {
    const [articles, sitemap] = await Promise.all([adminNewsForSeoQuality(), getPublishedNewsForSitemap()]);
    const report = buildNewsSeoReport(articles as Parameters<typeof buildNewsSeoReport>[0], sitemap.map((s) => s.slug), { url: SITE_URL, name: SITE_NAME, logo: absoluteUrl("/icon.jpg") });
    return { report, total: articles.length, published: articles.filter((a) => a.status === "published").length };
  } catch {
    return null;
  }
}

function Table({ items }: { items: HealthItem[] }) {
  return (
    <div className="mt-3 overflow-x-auto rounded-xl border border-slate-700">
      <table className="w-full min-w-[820px] border-collapse text-sm">
        <thead className="bg-slate-950 text-left text-[11px] uppercase tracking-wide text-slate-400">
          <tr><th scope="col" className="px-3 py-2">IPO</th><th scope="col" className="px-3 py-2">Type</th><th scope="col" className="px-3 py-2">Listing date (stored)</th><th scope="col" className="px-3 py-2">Issue price</th><th scope="col" className="px-3 py-2">Listing price (stored)</th><th scope="col" className="px-3 py-2">Status stored / by dates</th><th scope="col" className="px-3 py-2">Record updated</th></tr>
        </thead>
        <tbody>
          {items.map((i, n) => (
            <tr key={`${i.slug ?? i.name}-${n}`} className="border-t border-slate-800">
              <th scope="row" className="px-3 py-2 text-left font-bold">{i.slug ? <Link href={`/ipo/${i.slug}`} className="text-green-400 hover:underline" target="_blank">{i.name}</Link> : i.name}</th>
              <td className="px-3 py-2">{i.type}</td>
              <td className="px-3 py-2 tabular-nums">{i.listingDate}</td>
              <td className="px-3 py-2 tabular-nums">{i.issuePrice === null ? "--" : `₹${i.issuePrice.toLocaleString("en-IN")}`}</td>
              <td className="px-3 py-2 tabular-nums">{i.listingPrice}</td>
              <td className="px-3 py-2">{i.storedStatus} / {i.dateStatus}</td>
              <td className="px-3 py-2 tabular-nums text-slate-400">{i.updatedAt ? i.updatedAt.slice(0, 10) : "--"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function DataHealthPage() {
  await connection();
  // The proxy already gates /admin; verify the session here too (defence in depth).
  try {
    await requireAdmin(new Request("http://localhost/admin/data-health", { headers: await headers() }));
  } catch {
    redirect("/admin/login?next=/admin/data-health");
  }
  const [data, news] = await Promise.all([loadReport(), loadNewsReport()]);

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-10 text-white max-sm:py-6">
      <div className="mx-auto max-w-6xl">
        <p className="font-bold uppercase tracking-wider text-green-400">IPOWEB.IN ADMIN</p>
        <h1 className="mt-2 text-3xl font-black">IPO Data Health</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-300">Read-only review of listing data. Nothing on this page changes the database: verify each record against the official NSE/BSE source and correct it in the IPO form.</p>
        <Link href="/admin" className="mt-3 inline-block text-sm font-bold text-green-400 underline">← Back to IPO Admin</Link>

        {data === null ? (
          <p role="alert" className="mt-8 rounded-xl border border-red-500/40 p-6 font-bold text-red-300">IPO data could not be loaded. Try again shortly.</p>
        ) : (
          <>
            <ul aria-label="Summary" className="mt-6 flex flex-wrap gap-2 text-xs font-bold">
              <li className="rounded-full bg-slate-800 px-3 py-1">Records checked: {data.total}</li>
              {SECTIONS.map((s) => <li key={s.key} className={`rounded-full px-3 py-1 ${data.report[s.key].length ? "bg-yellow-500/15 text-yellow-200" : "bg-green-500/15 text-green-300"}`}><a href={`#${s.key}`}>{s.title}: {data.report[s.key].length}</a></li>)}
            </ul>
            {SECTIONS.map((s) => (
              <section key={s.key} id={s.key} aria-labelledby={`${s.key}-h`} className="mt-8 rounded-2xl border border-slate-700 bg-slate-900 p-5">
                <h2 id={`${s.key}-h`} className="text-lg font-black">{s.title} <span className="text-slate-400">({data.report[s.key].length})</span></h2>
                <p className="mt-1 text-sm text-slate-400">{s.help}</p>
                {data.report[s.key].length ? <Table items={data.report[s.key]} /> : <p className="mt-3 text-sm font-bold text-green-300">No records need review.</p>}
              </section>
            ))}
          </>
        )}

        <h2 id="news-seo" className="mt-14 text-2xl font-black">Market News SEO</h2>
        <p className="mt-2 max-w-3xl text-sm text-slate-300">Read-only checks of published news. Fix anything listed in the News editor; nothing here changes the database.</p>
        {news === null ? (
          <p role="alert" className="mt-6 rounded-xl border border-red-500/40 p-6 font-bold text-red-300">News data could not be loaded. Try again shortly.</p>
        ) : (
          <>
            <ul aria-label="News SEO summary" className="mt-6 flex flex-wrap gap-2 text-xs font-bold">
              <li className="rounded-full bg-slate-800 px-3 py-1">Articles checked: {news.total} ({news.published} published)</li>
              {NEWS_SECTIONS.map((s) => <li key={s.key} className={`rounded-full px-3 py-1 ${news.report[s.key].length ? "bg-yellow-500/15 text-yellow-200" : "bg-green-500/15 text-green-300"}`}><a href={`#news-${s.key}`}>{s.title}: {news.report[s.key].length}</a></li>)}
            </ul>
            {NEWS_SECTIONS.map((s) => (
              <section key={s.key} id={`news-${s.key}`} aria-labelledby={`news-${s.key}-h`} className="mt-6 rounded-2xl border border-slate-700 bg-slate-900 p-5">
                <h3 id={`news-${s.key}-h`} className="text-lg font-black">{s.title} <span className="text-slate-400">({news.report[s.key].length})</span></h3>
                <p className="mt-1 text-sm text-slate-400">{s.help}</p>
                {news.report[s.key].length ? (
                  <ul className="mt-3 divide-y divide-slate-800 rounded-xl border border-slate-700 text-sm">
                    {news.report[s.key].map((i, n) => (
                      <li key={`${i.slug}-${n}`} className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-2">
                        <span className="min-w-0">{i.status === "published" ? <Link href={`/market-news/${i.slug}`} target="_blank" className="font-bold text-green-400 hover:underline">{i.title}</Link> : <span className="font-bold">{i.title}</span>} <span className="text-xs uppercase text-slate-500">{i.status}</span></span>
                        <span className="text-xs text-slate-400">{i.detail}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-3 text-sm font-bold text-green-300">No articles need review.</p>}
              </section>
            ))}
          </>
        )}
      </div>
    </main>
  );
}
