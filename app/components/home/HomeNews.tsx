import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { formatNewsDate } from "@/app/market-news/_components/format";
import { newsCategoryName } from "@/lib/marketNews/categories";
import type { NewsListItem } from "@/lib/marketNews/repository";

type Variant = "feature" | "row";

/** Theme-aware news card (follows the site light/dark toggle) linking to the existing article page. */
export function HomeNewsCard({ item, variant = "feature", priority = false, showBreakingLabel = false }: { item: NewsListItem; variant?: Variant; priority?: boolean; showBreakingLabel?: boolean }) {
  const breaking = item.isBreaking || item.category === "breaking-news";
  const row = variant === "row";
  return (
    <article className={`group relative h-full overflow-hidden rounded-xl border border-slate-700/60 bg-slate-900 shadow-sm transition hover:border-green-500/60 hover:shadow-md ${row ? "flex gap-3 p-2.5" : "flex flex-col"}`}>
      {/* Fixed thumbnail box; object-contain shows the whole graphic (no crop, no zoom) on a neutral backdrop. */}
      <div className={`relative shrink-0 overflow-hidden bg-slate-800 ${row ? "h-20 w-28 rounded-lg sm:w-32" : "h-[120px] w-full md:h-[105px] lg:h-[115px]"}`}>
        {item.featuredImage.url ? (
          <Image src={item.featuredImage.url} alt={item.featuredImage.alt || item.title} fill priority={priority}
            sizes={row ? "128px" : "(max-width: 768px) 100vw, 33vw"} className="object-contain object-center" />
        ) : <span className="flex h-full items-center justify-center text-xs font-black text-slate-500">IPOWEB</span>}
        {breaking && !row ? <span className="absolute left-2 top-2 rounded bg-red-600 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-[#fff]">Breaking</span> : null}
        {breaking && row && showBreakingLabel ? <span className="absolute left-1 top-1 rounded bg-red-600 px-1.5 py-px text-[9px] font-black uppercase tracking-wide text-[#fff]">Breaking</span> : null}
      </div>
      <div className={`flex min-w-0 flex-1 flex-col ${row ? "gap-1.5" : "gap-1 px-2.5 py-2"}`}>
        <div className="flex min-w-0 items-center gap-2 text-[11px]">
          <span className="truncate rounded bg-green-500/10 px-1.5 py-0.5 font-black uppercase tracking-wide text-green-400">{newsCategoryName(item.category)}</span>
          {item.publishedAt ? <time dateTime={item.publishedAt} className="shrink-0 text-slate-400">{formatNewsDate(item.publishedAt)}</time> : null}
        </div>
        <h3 className="line-clamp-2 min-h-10 text-sm font-bold leading-5 text-white">
          {/* Whole card is clickable; the heading link is the accessible name. */}
          <Link href={`/market-news/${item.slug}`} className="after:absolute after:inset-0 group-hover:text-green-400">{item.title}</Link>
        </h3>
      </div>
    </article>
  );
}

const SectionTitle = ({ id, children }: { id: string; children: ReactNode }) => (
  <h2 id={id} className="flex items-center gap-2 text-lg font-black uppercase tracking-wide text-white sm:text-xl">
    <span className="h-5 w-1 rounded-full bg-green-500" aria-hidden="true" />{children}
  </h2>
);

export function BreakingNewsSection({ items, error }: { items: NewsListItem[]; error?: boolean }) {
  return (
    <section aria-labelledby="breaking-news" className="mx-auto max-w-[1500px] px-5 pt-5 max-md:px-3">
      <div className="flex items-center justify-between gap-3">
        <SectionTitle id="breaking-news"><span className="relative flex size-2.5" aria-hidden="true"><span className="absolute inline-flex size-full animate-ping rounded-full bg-red-500 opacity-60 motion-reduce:animate-none" /><span className="relative inline-flex size-2.5 rounded-full bg-red-500" /></span>Breaking News</SectionTitle>
      </div>
      {error ? (
        <p className="mt-3 rounded-xl border border-slate-700/60 bg-slate-900 p-5 text-center shadow-sm text-sm text-slate-400">News is temporarily unavailable.</p>
      ) : items.length === 0 ? (
        <p className="mt-3 rounded-xl border border-slate-700/60 bg-slate-900 p-5 text-center shadow-sm text-sm text-slate-400">No market news has been published yet.</p>
      ) : (
        <div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{/* Same card + grid as "Latest IPO News & Updates" below. */}
          {items.map((item, i) => <HomeNewsCard key={item.slug} item={item} variant="row" priority={i === 0} showBreakingLabel />)}
        </div>
      )}
      <div className="mt-3 flex justify-center">
        <Link href="/market-news" className="inline-flex items-center gap-2 rounded-lg bg-green-500 px-6 py-2.5 text-sm font-black uppercase tracking-wide text-slate-950 transition hover:bg-green-400">
          View All Market News <span aria-hidden="true">→</span>
        </Link>
      </div>
    </section>
  );
}

export function LatestIPONewsSection({ items, error }: { items: NewsListItem[]; error?: boolean }) {
  return (
    <section aria-labelledby="latest-ipo-news" className="mx-auto max-w-[1500px] px-5 pb-8 pt-2 max-md:px-3">
      <div className="flex items-end justify-between gap-3">
        <SectionTitle id="latest-ipo-news">Latest IPO News &amp; Updates</SectionTitle>
        <Link href="/market-news/category/ipo-news" className="text-sm font-bold text-green-500 hover:underline">More News →</Link>
      </div>
      {error ? (
        <p className="mt-3 rounded-xl border border-slate-700/60 bg-slate-900 p-5 text-center shadow-sm text-sm text-slate-400">News is temporarily unavailable.</p>
      ) : items.length === 0 ? (
        <p className="mt-3 rounded-xl border border-slate-700/60 bg-slate-900 p-5 text-center shadow-sm text-sm text-slate-400">No IPO news has been published yet.</p>
      ) : (
        <div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => <HomeNewsCard key={item.slug} item={item} variant="row" />)}
        </div>
      )}
    </section>
  );
}
