import Link from "next/link";
import type { NewsListItem } from "@/lib/marketNews/repository";

const date = (iso: string | null) => (iso ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso)) : "");

/** Published Market News linked to this IPO in the News Admin (none → hidden). */
export function IPONews({ ipoName, items }: { ipoName: string; items: NewsListItem[] }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="ipo-news" className="mt-8 rounded-3xl border border-slate-800 bg-slate-950 p-7 max-sm:p-4">
      <h2 id="ipo-news" className="text-2xl font-black text-green-400">{ipoName} IPO News</h2>
      <ul className="mt-4 divide-y divide-slate-800">
        {items.map((item) => (
          <li key={item.slug} className="py-3">
            <Link href={`/market-news/${item.slug}`} className="font-bold leading-snug text-slate-100 hover:text-green-400 hover:underline">{item.title}</Link>
            {item.publishedAt ? <p className="mt-1 text-xs text-slate-500"><time dateTime={item.publishedAt}>{date(item.publishedAt)}</time></p> : null}
          </li>
        ))}
      </ul>
      <Link href="/market-news" className="mt-4 inline-block text-sm font-bold text-green-400 hover:underline">All market news →</Link>
    </section>
  );
}
