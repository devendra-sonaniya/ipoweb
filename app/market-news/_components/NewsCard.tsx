import Image from "next/image";
import Link from "next/link";
import { newsCategoryName } from "@/lib/marketNews/categories";
import { formatNewsDate, newsCategoryPath, newsPath } from "./format";

export type NewsCardItem = {
  slug: string; title: string; summary: string; category: string; author: string;
  publishedAt: string | null; isBreaking?: boolean;
  featuredImage: { url: string; alt: string; width?: number; height?: number };
};

function Thumb({ item, sizes, priority = false }: { item: NewsCardItem; sizes: string; priority?: boolean }) {
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-neutral-100">
      {item.featuredImage.url ? (
        <Image src={item.featuredImage.url} alt={item.featuredImage.alt || item.title} fill sizes={sizes} priority={priority} className="object-cover transition duration-300 group-hover:scale-[1.02]" />
      ) : (
        <div className="flex h-full items-center justify-center text-sm font-bold text-emerald-900/40">IPOWEB</div>
      )}
    </div>
  );
}

export function CategoryBadge({ slug, breaking }: { slug: string; breaking?: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {breaking ? <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-[#fff]">Breaking</span> : null}
      <Link href={newsCategoryPath(slug)} className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-800 ring-1 ring-emerald-200 hover:bg-emerald-100">
        {newsCategoryName(slug)}
      </Link>
    </span>
  );
}

function Meta({ item }: { item: NewsCardItem }) {
  return (
    <p className="text-xs text-neutral-500">
      <span className="font-semibold text-neutral-700">{item.author}</span>
      {item.publishedAt ? <> · <time dateTime={item.publishedAt}>{formatNewsDate(item.publishedAt)}</time></> : null}
    </p>
  );
}

/** Grid card on desktop, compact horizontal card on mobile. */
export function NewsCard({ item }: { item: NewsCardItem }) {
  return (
    <article className="group flex gap-3 border-b border-neutral-200 pb-4 sm:flex-col sm:gap-3 sm:border-0 sm:pb-0">
      <Link href={newsPath(item.slug)} className="w-[38%] shrink-0 sm:w-full" tabIndex={-1} aria-hidden="true">
        <Thumb item={item} sizes="(max-width: 640px) 40vw, (max-width: 1024px) 45vw, 30vw" />
      </Link>
      <div className="min-w-0 flex-1 space-y-1.5">
        <CategoryBadge slug={item.category} breaking={item.isBreaking} />
        <h3 className="line-clamp-3 text-[15px] font-bold leading-snug text-neutral-900 sm:text-lg">
          <Link href={newsPath(item.slug)} className="hover:text-emerald-800">{item.title}</Link>
        </h3>
        <p className="hidden line-clamp-2 text-sm leading-6 text-neutral-600 sm:block">{item.summary}</p>
        <Meta item={item} />
        <Link href={newsPath(item.slug)} className="hidden text-sm font-bold text-emerald-800 hover:underline sm:inline-block" aria-label={`Read more: ${item.title}`}>Read More →</Link>
      </div>
    </article>
  );
}

export function FeaturedNewsCard({ item }: { item: NewsCardItem }) {
  return (
    <article className="group grid gap-5 lg:grid-cols-[1.4fr_1fr] lg:items-center">
      <Link href={newsPath(item.slug)} tabIndex={-1} aria-hidden="true"><Thumb item={item} sizes="(max-width: 1024px) 100vw, 60vw" priority /></Link>
      <div className="space-y-3">
        <CategoryBadge slug={item.category} breaking={item.isBreaking} />
        <h2 className="text-2xl font-black leading-tight text-neutral-900 sm:text-3xl">
          <Link href={newsPath(item.slug)} className="hover:text-emerald-800">{item.title}</Link>
        </h2>
        <p className="text-base leading-7 text-neutral-600">{item.summary}</p>
        <Meta item={item} />
        <Link href={newsPath(item.slug)} className="inline-flex rounded-full bg-emerald-800 px-5 py-2 text-sm font-bold text-[#fff] hover:bg-emerald-900">Read More</Link>
      </div>
    </article>
  );
}

export function CompactNewsLink({ item, rank }: { item: NewsCardItem; rank?: number }) {
  return (
    <li className="flex gap-3 border-b border-neutral-200 py-3 last:border-0">
      {rank ? <span className="text-2xl font-black leading-none text-emerald-800/30">{rank}</span> : null}
      <div className="min-w-0">
        <Link href={newsPath(item.slug)} className="line-clamp-2 font-semibold leading-snug text-neutral-900 hover:text-emerald-800">{item.title}</Link>
        <p className="mt-1 text-xs text-neutral-500">{newsCategoryName(item.category)} · {formatNewsDate(item.publishedAt)}</p>
      </div>
    </li>
  );
}
