import type { Metadata } from "next";
import Link from "next/link";
import { createPageMetadata, SeoPageLayout } from "@/lib/seo";
import { getBreakingNews, getFeaturedNews, getPublishedNewsPage, getTrendingNews } from "@/lib/marketNews/repository";
import { CategoryNav, NewsSearch, Pagination } from "../_components/CategoryNav";
import { CompactNewsLink, FeaturedNewsCard, NewsCard } from "../_components/NewsCard";
import { newsCategoryPath, newsPath } from "../_components/format";
import { LatestWebStories } from "@/app/components/WebStoryCard";
import { latestWebStories } from "@/lib/webStories";
import { getPublishedStories } from "@/lib/webStoryStore/publicStories";

const TITLE = "Market News – IPO, Stock Market & Company Results News | IPOWEB";
const DESCRIPTION = "Latest IPO news, mainboard and SME IPO updates, stock market news, company results and IPOWEB analysis in Hindi and English.";
const SECTIONS = [
  { slug: "ipo-news", title: "IPO News" },
  { slug: "stock-market", title: "Stock Market" },
  { slug: "company-results", title: "Company Results" },
  { slug: "sme-ipo", title: "SME IPO" },
] as const;

type Props = { searchParams: Promise<{ q?: string | string[]; page?: string | string[] }> };
const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v) ?? "";

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const params = await searchParams;
  const page = Number(one(params.page)) || 1;
  return createPageMetadata({
    title: page > 1 ? `Market News – Page ${page} | IPOWEB` : TITLE,
    description: DESCRIPTION,
    path: page > 1 ? `/market-news?page=${page}` : "/market-news",
    index: !one(params.q).trim(),
  });
}

function SectionHeading({ title, href }: { title: string; href?: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4 border-b-2 border-emerald-800 pb-2">
      <h2 className="text-xl font-black text-neutral-900 sm:text-2xl">{title}</h2>
      {href ? <Link href={href} className="text-sm font-bold text-emerald-800 hover:underline">View all →</Link> : null}
    </div>
  );
}

const Grid = ({ children }: { children: React.ReactNode }) => <div className="grid gap-4 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-8 lg:grid-cols-3">{children}</div>;

export default async function MarketNewsPage({ searchParams }: Props) {
  const params = await searchParams;
  const q = one(params.q).trim().slice(0, 100);
  const page = Math.max(1, Number(one(params.page)) || 1);
  const pageHref = (n: number) => `/market-news?${new URLSearchParams({ ...(q ? { q } : {}), ...(n > 1 ? { page: String(n) } : {}) })}`;

  const [latest, featured, trending, breaking, sections] = await Promise.all([
    getPublishedNewsPage({ q: q || undefined, page, limit: 12 }),
    q || page > 1 ? null : getFeaturedNews(),
    q ? [] : getTrendingNews(5),
    q || page > 1 ? [] : getBreakingNews(5),
    q || page > 1 ? [] : Promise.all(SECTIONS.map(async (s) => ({ ...s, items: (await getPublishedNewsPage({ category: s.slug, limit: 3 })).items }))),
  ]);
  const latestItems = featured ? latest.items.filter((item) => item.slug !== featured.slug) : latest.items;

  return (
    <SeoPageLayout name={TITLE} description={DESCRIPTION} path="/market-news" breadcrumbLabel="Market News">
      <header className="space-y-5">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-emerald-800">IPOWEB</p>
          <h1 className="mt-1 text-4xl font-black tracking-tight text-neutral-950 sm:text-5xl">Market News</h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-neutral-600">IPO, stock market and company news, reviewed and published by the IPOWEB desk. Hindi और English दोनों में।</p>
        </div>
        <NewsSearch defaultValue={q} />
        <CategoryNav />
      </header>

      {!q && page === 1 ? <div className="mt-8"><LatestWebStories stories={latestWebStories(8, await getPublishedStories())} title="Web Stories" tone="light" /></div> : null}

      {breaking.length ? (
        <section aria-label="Breaking news" className="mt-8 flex flex-col gap-2 rounded-2xl bg-rose-50 p-4 ring-1 ring-rose-200 sm:flex-row sm:items-center">
          <span className="shrink-0 rounded-full bg-rose-600 px-3 py-1 text-xs font-black uppercase tracking-wide text-[#fff]">Breaking</span>
          <ul className="flex min-w-0 flex-col gap-1 sm:flex-row sm:flex-wrap sm:gap-x-6">
            {breaking.map((item) => <li key={item.slug} className="min-w-0"><Link href={newsPath(item.slug)} className="line-clamp-1 font-semibold text-rose-900 hover:underline">{item.title}</Link></li>)}
          </ul>
        </section>
      ) : null}

      {q ? (
        <section className="mt-10" aria-labelledby="search-results">
          <SectionHeading title={`Results for “${q}” (${latest.total})`} />
          <h2 id="search-results" className="sr-only">Search results</h2>
          {latest.items.length ? <Grid>{latest.items.map((item) => <NewsCard key={item.slug} item={item} />)}</Grid>
            : <p className="rounded-2xl bg-neutral-50 p-10 text-center text-neutral-600">No published news matches your search. <Link href="/market-news" className="font-bold text-emerald-800">View all news</Link></p>}
          <Pagination page={latest.page} pages={latest.pages} href={pageHref} />
        </section>
      ) : (
        <>
          {featured ? <section aria-label="Featured news" className="mt-10"><FeaturedNewsCard item={featured} /></section> : null}

          <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px]">
            <section aria-labelledby="latest-news">
              <SectionHeading title={page > 1 ? `Latest News – Page ${page}` : "Latest News"} />
              <h2 id="latest-news" className="sr-only">Latest News</h2>
              {latestItems.length ? <div className="grid gap-4 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-8">{latestItems.map((item) => <NewsCard key={item.slug} item={item} />)}</div>
                : <p className="rounded-2xl bg-neutral-50 p-10 text-center text-neutral-600">{featured ? "More news coming soon." : "No market news has been published yet."}</p>}
              <Pagination page={latest.page} pages={latest.pages} href={pageHref} />
            </section>
            <aside aria-labelledby="trending-news" className="lg:sticky lg:top-6 lg:self-start">
              <div className="rounded-2xl border border-neutral-200 p-5">
                <h2 id="trending-news" className="text-lg font-black text-neutral-900">🔥 Trending News</h2>
                {trending.length ? <ol className="mt-2">{trending.map((item, i) => <CompactNewsLink key={item.slug} item={item} rank={i + 1} />)}</ol>
                  : <p className="mt-3 text-sm text-neutral-500">Trending stories appear here once readers start viewing articles.</p>}
              </div>
            </aside>
          </div>

          {sections.filter((s) => s.items.length).map((s) => (
            <section key={s.slug} aria-label={s.title} className="mt-14">
              <SectionHeading title={s.title} href={newsCategoryPath(s.slug)} />
              <Grid>{s.items.map((item) => <NewsCard key={item.slug} item={item} />)}</Grid>
            </section>
          ))}
        </>
      )}
    </SeoPageLayout>
  );
}
