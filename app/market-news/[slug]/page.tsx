import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { newsCategoryName } from "@/lib/marketNews/categories";
import { getPublishedNewsBySlug, getRelatedNews } from "@/lib/marketNews/repository";
import { absoluteUrl, createBreadcrumbSchema, createPageMetadata, SITE_NAME, SITE_URL, StructuredData } from "@/lib/seo";
import { ArticleView } from "../_components/ArticleView";
import { NewsCard } from "../_components/NewsCard";
import { ShareLinks } from "../_components/ShareLinks";
import { ViewTracker } from "../_components/ViewTracker";
import { newsCategoryPath, newsPath } from "../_components/format";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await getPublishedNewsBySlug((await params).slug);
  if (!article) return { title: "News not found | IPOWEB", robots: { index: false } };
  const title = article.seoTitle || `${article.title} | IPOWEB`;
  const description = article.seoDescription || article.summary;
  const base = createPageMetadata({ title, description, path: newsPath(article.slug) });
  const images = article.featuredImage.url
    ? [{ url: article.featuredImage.url, alt: article.featuredImage.alt, ...(article.featuredImage.width ? { width: article.featuredImage.width, height: article.featuredImage.height } : {}) }]
    : [{ url: absoluteUrl("/icon.jpg"), alt: SITE_NAME }];
  return {
    ...base,
    keywords: article.tags,
    authors: [{ name: article.author }],
    openGraph: {
      ...base.openGraph, type: "article", images,
      publishedTime: article.publishedAt ?? undefined, modifiedTime: article.updatedAt,
      section: newsCategoryName(article.category), tags: article.tags, authors: [article.author],
    },
    twitter: { card: "summary_large_image", title, description, images: images.map((i) => i.url) },
  };
}

export default async function NewsArticlePage({ params }: Props) {
  const article = await getPublishedNewsBySlug((await params).slug);
  if (!article) notFound();
  const related = article.category ? await getRelatedNews(article.category, article.slug, 3) : [];
  const url = absoluteUrl(newsPath(article.slug));

  return (
    <>
      <StructuredData data={[
        {
          "@context": "https://schema.org",
          "@type": "NewsArticle",
          "@id": `${url}#article`,
          mainEntityOfPage: url,
          headline: article.title.slice(0, 110),
          description: article.summary,
          image: article.featuredImage.url ? [article.featuredImage.url] : [absoluteUrl("/icon.jpg")],
          datePublished: article.publishedAt,
          dateModified: article.updatedAt,
          articleSection: newsCategoryName(article.category),
          keywords: article.tags.join(", "),
          inLanguage: "en-IN",
          author: { "@type": "Organization", name: article.author, url: `${SITE_URL}/` },
          publisher: { "@id": `${SITE_URL}/#organization`, "@type": "Organization", name: SITE_NAME, logo: { "@type": "ImageObject", url: absoluteUrl("/icon.jpg") } },
          ...(article.sourceUrl ? { isBasedOn: article.sourceUrl } : {}),
        },
        createBreadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Market News", path: "/market-news" },
          { name: newsCategoryName(article.category), path: newsCategoryPath(article.category) },
          { name: article.title, path: newsPath(article.slug) },
        ]),
      ]} />
      <ViewTracker slug={article.slug} />
      <ArticleView article={article} aside={<ShareLinks url={url} title={article.title} />} />
      {related.length ? (
        <section aria-labelledby="related-news" className="mx-auto mt-14 max-w-6xl">
          <h2 id="related-news" className="mb-5 border-b-2 border-emerald-800 pb-2 text-xl font-black text-neutral-900 sm:text-2xl">Related News</h2>
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-8 lg:grid-cols-3">{related.map((item) => <NewsCard key={item.slug} item={item} />)}</div>
        </section>
      ) : null}
    </>
  );
}
