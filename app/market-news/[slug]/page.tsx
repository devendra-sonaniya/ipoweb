import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { newsCategoryName } from "@/lib/marketNews/categories";
import { getPublishedNewsBySlug, getRelatedNews } from "@/lib/marketNews/repository";
import { buildNewsArticleJsonLd, effectiveNewsSeo, newsLanguage, newsLocale } from "@/lib/marketNews/seo";
import { absoluteUrl, createBreadcrumbSchema, createPageMetadata, SITE_NAME, SITE_URL, StructuredData } from "@/lib/seo";
import { getRelatedIposByIds } from "@/lib/relatedIpos";
import { ArticleView } from "../_components/ArticleView";
import { NewsCard } from "../_components/NewsCard";
import { RelatedIPOs } from "../_components/RelatedIPOs";
import { ShareLinks } from "../_components/ShareLinks";
import { ViewTracker } from "../_components/ViewTracker";
import { LatestWebStories } from "@/app/components/WebStoryCard";
import { webStoriesForNewsArticle } from "@/lib/webStories";
import { getPublishedStories } from "@/lib/webStoryStore/publicStories";
import { newsCategoryPath, newsPath } from "../_components/format";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await getPublishedNewsBySlug((await params).slug);
  if (!article) return { title: "News not found | IPOWEB", robots: { index: false } };
  // Stored SEO (manual or automatic) wins; older articles get it generated from their own text.
  const seo = effectiveNewsSeo(article);
  const { title, description } = seo;
  const keywords = [seo.keywords.primary, ...seo.keywords.secondary].filter(Boolean);
  const base = createPageMetadata({ title, description, path: newsPath(article.slug) });
  // Hindi articles are declared as hi-IN (hreflang and Open Graph locale), English ones as en-IN.
  const locale = newsLocale(newsLanguage(article));
  const canonical = absoluteUrl(newsPath(article.slug));
  const images = article.featuredImage.url
    ? [{ url: article.featuredImage.url, alt: article.featuredImage.alt, ...(article.featuredImage.width ? { width: article.featuredImage.width, height: article.featuredImage.height } : {}) }]
    : [{ url: absoluteUrl("/icon.jpg"), alt: SITE_NAME }];
  return {
    ...base,
    alternates: { canonical, languages: { [locale.bcp47]: canonical } },
    keywords: keywords.length ? keywords : article.tags,
    authors: [{ name: article.author }],
    openGraph: {
      ...base.openGraph, type: "article", locale: locale.og, images,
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
  // Selected in the News Admin; ids whose IPO no longer exists are skipped. A lookup failure hides the section only.
  const relatedIpos = await getRelatedIposByIds(article.relatedIpoIds).catch((error) => { console.error("Unable to load related IPOs.", error); return []; });
  const url = absoluteUrl(newsPath(article.slug));
  // Only News stories that link this article (published ones); none → no section.
  const newsStories = webStoriesForNewsArticle(article.slug, await getPublishedStories());

  return (
    <>
      <StructuredData data={[
        buildNewsArticleJsonLd(article, { url: SITE_URL, name: SITE_NAME, logo: absoluteUrl("/icon.jpg"), articleUrl: url }),
        createBreadcrumbSchema([
          { name: "Home", path: "/" },
          { name: "Market News", path: "/market-news" },
          { name: newsCategoryName(article.category), path: newsCategoryPath(article.category) },
          { name: article.title, path: newsPath(article.slug) },
        ]),
      ]} />
      <ViewTracker slug={article.slug} />
      <ArticleView article={article} lang={newsLanguage(article)} aside={<><RelatedIPOs ipos={relatedIpos} /><ShareLinks url={url} title={article.title} /></>} />
      {newsStories.length ? <div className="mx-auto mt-10 max-w-6xl"><LatestWebStories stories={newsStories} title="Web Stories on this news" tone="light" /></div> : null}
      {related.length ? (
        <section aria-labelledby="related-news" className="mx-auto mt-14 max-w-6xl">
          <h2 id="related-news" className="mb-5 border-b-2 border-emerald-800 pb-2 text-xl font-black text-neutral-900 sm:text-2xl">Related News</h2>
          <div className="grid gap-4 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-8 lg:grid-cols-3">{related.map((item) => <NewsCard key={item.slug} item={item} />)}</div>
        </section>
      ) : null}
    </>
  );
}
