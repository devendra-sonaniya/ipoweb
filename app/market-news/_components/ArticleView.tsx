import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { newsCategoryName } from "@/lib/marketNews/categories";
import { mentionsUnofficialData } from "@/lib/marketNews/schema";
import { CategoryBadge } from "./NewsCard";
import { formatNewsDate, newsCategoryPath } from "./format";

export type ArticleViewData = {
  title: string; summary: string; content: string; category: string; author: string;
  tags: string[]; highlights: string[]; sourceName: string; sourceUrl: string;
  relatedLinks: Array<{ label: string; url: string }>; isBreaking: boolean;
  featuredImage: { url: string; alt: string; width: number; height: number };
  publishedAt: string | null; updatedAt: string | null;
};

/* ---- Plain-text article renderer: no HTML is ever injected. ---- */

const safeHref = (url: string) => /^\/(?!\/)/.test(url) || /^https?:\/\//i.test(url) ? url : null;

function Inline({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  const pattern = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    const href = match[3] ? safeHref(match[3]) : null;
    if (match[1]) parts.push(<strong key={match.index} className="font-bold text-neutral-900">{match[1]}</strong>);
    else if (href) parts.push(href.startsWith("/")
      ? <Link key={match.index} href={href} className="font-semibold text-emerald-800 underline underline-offset-2">{match[2]}</Link>
      : <a key={match.index} href={href} target="_blank" rel="nofollow noopener noreferrer" className="font-semibold text-emerald-800 underline underline-offset-2">{match[2]}</a>);
    else parts.push(match[0]);
    last = match.index + match[0].length;
  }
  parts.push(text.slice(last));
  return <>{parts}</>;
}

export function ArticleBody({ content }: { content: string }) {
  const blocks = content.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="space-y-5 text-[17px] leading-8 text-neutral-800">
      {blocks.map((block, index) => {
        const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
        const heading = block.match(/^(#{1,4})\s+(.+)$/);
        if (heading && lines.length === 1) {
          return heading[1].length <= 2
            ? <h2 key={index} className="pt-2 text-2xl font-black leading-snug text-neutral-900"><Inline text={heading[2]} /></h2>
            : <h3 key={index} className="pt-1 text-xl font-bold leading-snug text-neutral-900"><Inline text={heading[2]} /></h3>;
        }
        if (lines.every((l) => /^[-*•]\s+/.test(l))) {
          return <ul key={index} className="list-disc space-y-2 pl-6 marker:text-emerald-700">{lines.map((l, i) => <li key={i}><Inline text={l.replace(/^[-*•]\s+/, "")} /></li>)}</ul>;
        }
        if (lines.every((l) => /^\d+[.)]\s+/.test(l))) {
          return <ol key={index} className="list-decimal space-y-2 pl-6 marker:font-bold marker:text-emerald-700">{lines.map((l, i) => <li key={i}><Inline text={l.replace(/^\d+[.)]\s+/, "")} /></li>)}</ol>;
        }
        return <p key={index}>{lines.map((l, i) => <span key={i}>{i ? <br /> : null}<Inline text={l} /></span>)}</p>;
      })}
    </div>
  );
}

export function UnofficialDataNotice() {
  return (
    <aside className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-900" role="note">
      <strong>Unofficial data notice:</strong> GMP (Grey Market Premium) and grey-market figures are unofficial, unregulated indicators.
      They are not published by SEBI, NSE, BSE or the company and can change quickly. Do not treat them as investment advice.
    </aside>
  );
}

export function ArticleView({ article, breadcrumb = true, aside, lang }: { article: ArticleViewData; breadcrumb?: boolean; aside?: ReactNode; lang?: "hi" | "en" }) {
  const updated = article.updatedAt && article.publishedAt && article.updatedAt.slice(0, 16) !== article.publishedAt.slice(0, 16);
  return (
    <article lang={lang} className="mx-auto max-w-3xl">
      {breadcrumb ? (
        <nav aria-label="Breadcrumb" className="mb-5 text-sm text-neutral-500">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li><Link href="/" className="hover:text-emerald-800">Home</Link></li><li aria-hidden="true">/</li>
            <li><Link href="/market-news" className="hover:text-emerald-800">Market News</Link></li><li aria-hidden="true">/</li>
            <li>{article.category ? <Link href={newsCategoryPath(article.category)} className="hover:text-emerald-800">{newsCategoryName(article.category)}</Link> : "Uncategorised"}</li>
          </ol>
        </nav>
      ) : null}
      {article.category ? <CategoryBadge slug={article.category} breaking={article.isBreaking} /> : null}
      <h1 className="mt-3 text-3xl font-black leading-tight text-neutral-950 sm:text-[2.6rem] sm:leading-[1.15]">{article.title || "Untitled article"}</h1>
      {article.summary ? <p className="mt-4 text-lg leading-8 text-neutral-600">{article.summary}</p> : null}
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1 border-y border-neutral-200 py-3 text-sm text-neutral-600">
        <span>By <strong className="text-neutral-900">{article.author}</strong></span>
        {article.publishedAt ? <span>Published <time dateTime={article.publishedAt}>{formatNewsDate(article.publishedAt)}</time></span> : <span className="font-semibold text-amber-700">Not published</span>}
        {updated ? <span>Updated <time dateTime={article.updatedAt!}>{formatNewsDate(article.updatedAt)}</time></span> : null}
      </div>
      {article.featuredImage.url ? (
        <figure className="mt-6">
          <div className="relative aspect-video overflow-hidden rounded-2xl bg-neutral-100">
            <Image src={article.featuredImage.url} alt={article.featuredImage.alt || article.title} fill priority sizes="(max-width: 768px) 100vw, 768px" className="object-cover" />
          </div>
          {article.featuredImage.alt ? <figcaption className="mt-2 text-xs text-neutral-500">{article.featuredImage.alt}</figcaption> : null}
        </figure>
      ) : null}
      {article.highlights.length ? (
        <section aria-labelledby="key-highlights" className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 sm:p-6">
          <h2 id="key-highlights" className="text-lg font-black text-emerald-900">Key Highlights</h2>
          <ul className="mt-3 space-y-2 text-[15px] leading-7 text-neutral-800">
            {article.highlights.map((h, i) => <li key={i} className="flex gap-2"><span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-emerald-700" aria-hidden="true" /><span><Inline text={h} /></span></li>)}
          </ul>
        </section>
      ) : null}
      <div className="mt-8"><ArticleBody content={article.content} /></div>
      {mentionsUnofficialData(article.title, article.summary, article.content, ...article.highlights) ? <div className="mt-8"><UnofficialDataNotice /></div> : null}
      {article.sourceName ? (
        <p className="mt-8 rounded-xl bg-neutral-50 p-4 text-sm text-neutral-700">
          <strong className="text-neutral-900">Source:</strong>{" "}
          {article.sourceUrl ? <a href={article.sourceUrl} target="_blank" rel="nofollow noopener noreferrer" className="font-semibold text-emerald-800 underline underline-offset-2">{article.sourceName}</a> : article.sourceName}
        </p>
      ) : null}
      {article.relatedLinks.length ? (
        <section aria-labelledby="related-links" className="mt-6">
          <h2 id="related-links" className="text-base font-black text-neutral-900">Related IPO &amp; Stock Links</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {article.relatedLinks.map((link) => {
              const href = safeHref(link.url);
              if (!href) return null;
              const className = "inline-flex rounded-full border border-emerald-200 px-4 py-1.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-50";
              return <li key={link.url + link.label}>{href.startsWith("/") ? <Link href={href} className={className}>{link.label}</Link> : <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{link.label}</a>}</li>;
            })}
          </ul>
        </section>
      ) : null}
      {article.tags.length ? (
        <ul className="mt-6 flex flex-wrap gap-2" aria-label="Tags">
          {article.tags.map((tag) => <li key={tag}><Link href={`/market-news?q=${encodeURIComponent(tag)}`} className="rounded-md bg-neutral-100 px-2.5 py-1 text-xs font-semibold text-neutral-600 hover:bg-emerald-50 hover:text-emerald-800">#{tag}</Link></li>)}
        </ul>
      ) : null}
      {aside}
    </article>
  );
}
