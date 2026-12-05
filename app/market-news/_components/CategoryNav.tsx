import Link from "next/link";
import { NEWS_CATEGORIES } from "@/lib/marketNews/categories";
import { newsCategoryPath } from "./format";

export function CategoryNav({ active }: { active?: string }) {
  const linkClass = (on: boolean) =>
    `shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${on ? "bg-emerald-800 text-[#fff]" : "bg-neutral-100 text-neutral-700 hover:bg-emerald-50 hover:text-emerald-800"}`;
  return (
    <nav aria-label="News categories" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
      <ul className="flex w-max gap-2 pb-1">
        <li><Link href="/market-news" className={linkClass(!active)} aria-current={!active ? "page" : undefined}>All News</Link></li>
        {NEWS_CATEGORIES.map((c) => (
          <li key={c.slug}><Link href={newsCategoryPath(c.slug)} className={linkClass(active === c.slug)} aria-current={active === c.slug ? "page" : undefined}>{c.name}</Link></li>
        ))}
      </ul>
    </nav>
  );
}

export function NewsSearch({ defaultValue = "" }: { defaultValue?: string }) {
  return (
    <form action="/market-news" method="get" role="search" className="flex w-full max-w-xl items-center gap-2 rounded-full border border-neutral-300 bg-[#fff] p-1.5 pl-5 shadow-sm focus-within:border-emerald-700 focus-within:ring-2 focus-within:ring-emerald-700/20">
      <label htmlFor="news-search" className="sr-only">Search news</label>
      <input id="news-search" name="q" type="search" defaultValue={defaultValue} maxLength={100} placeholder="Search IPO, stock or company news…" className="min-w-0 flex-1 bg-transparent text-[15px] text-neutral-900 outline-none placeholder:text-neutral-400" />
      <button type="submit" className="rounded-full bg-emerald-800 px-5 py-2 text-sm font-bold text-[#fff] hover:bg-emerald-900">Search</button>
    </form>
  );
}

export function Pagination({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-3">
      {page > 1 ? <Link href={href(page - 1)} className="rounded-full border border-neutral-300 px-5 py-2 text-sm font-bold text-neutral-800 hover:border-emerald-700 hover:text-emerald-800">← Newer</Link> : null}
      <span className="text-sm text-neutral-500">Page {page} of {pages}</span>
      {page < pages ? <Link href={href(page + 1)} className="rounded-full bg-emerald-800 px-5 py-2 text-sm font-bold text-[#fff] hover:bg-emerald-900">Load More →</Link> : null}
    </nav>
  );
}
