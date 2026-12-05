import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getNewsCategory } from "@/lib/marketNews/categories";
import { getPublishedNewsPage } from "@/lib/marketNews/repository";
import { createPageMetadata, createBreadcrumbSchema, createWebPageSchema, StructuredData } from "@/lib/seo";
import { CategoryNav, NewsSearch, Pagination } from "../../_components/CategoryNav";
import { NewsCard } from "../../_components/NewsCard";
import { newsCategoryPath } from "../../_components/format";

type Props = { params: Promise<{ category: string }>; searchParams: Promise<{ page?: string | string[] }> };
const pageOf = (v?: string | string[]) => Math.max(1, Number(Array.isArray(v) ? v[0] : v) || 1);

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const category = getNewsCategory((await params).category);
  if (!category) return { title: "Category not found | IPOWEB", robots: { index: false } };
  const page = pageOf((await searchParams).page);
  const path = newsCategoryPath(category.slug) + (page > 1 ? `?page=${page}` : "");
  return createPageMetadata({
    title: `${category.name} – Latest ${category.name}${page > 1 ? ` (Page ${page})` : ""} | IPOWEB Market News`,
    description: `Latest ${category.name} updates on IPOWEB Market News, reviewed and published by the IPOWEB desk.`,
    path,
  });
}

export default async function NewsCategoryPage({ params, searchParams }: Props) {
  const category = getNewsCategory((await params).category);
  if (!category) notFound();
  const page = pageOf((await searchParams).page);
  const result = await getPublishedNewsPage({ category: category.slug, page, limit: 12 });
  const path = newsCategoryPath(category.slug);

  return (
    <>
      <StructuredData data={[
        createWebPageSchema({ name: `${category.name} | IPOWEB Market News`, description: `Latest ${category.name} on IPOWEB.`, path }),
        createBreadcrumbSchema([{ name: "Home", path: "/" }, { name: "Market News", path: "/market-news" }, { name: category.name, path }]),
      ]} />
      <header className="space-y-5">
        <nav aria-label="Breadcrumb" className="text-sm text-neutral-500"><Link href="/" className="hover:text-emerald-800">Home</Link> / <Link href="/market-news" className="hover:text-emerald-800">Market News</Link> / {category.name}</nav>
        <h1 className="text-4xl font-black tracking-tight text-neutral-950">{category.name}</h1>
        <NewsSearch />
        <CategoryNav active={category.slug} />
      </header>
      <section className="mt-10" aria-label={`${category.name} articles`}>
        {result.items.length ? (
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-8 lg:grid-cols-3">{result.items.map((item) => <NewsCard key={item.slug} item={item} />)}</div>
        ) : (
          <p className="rounded-2xl bg-neutral-50 p-10 text-center text-neutral-600">No {category.name} articles published yet. <Link href="/market-news" className="font-bold text-emerald-800">See all market news</Link></p>
        )}
        <Pagination page={result.page} pages={result.pages} href={(n) => (n > 1 ? `${path}?page=${n}` : path)} />
      </section>
    </>
  );
}
