import Image from "next/image";
import { storyTypeOfCard, type WebStory } from "@/lib/webStories";

const CATEGORY = { MAINBOARD: { label: "Mainboard IPO", tone: "text-sky-400", light: "text-sky-700" }, SME: { label: "SME IPO", tone: "text-yellow-400", light: "text-amber-700" } } as const;
const OTHER = { NEWS: { tone: "text-emerald-400", light: "text-emerald-800" }, MANUAL_IMAGE: { tone: "text-violet-300", light: "text-violet-800" } } as const;
/** Display name, colour and label for any story type (IPO stories keep their original look). */
function look(story: WebStory) {
  const type = storyTypeOfCard(story);
  if (type === "IPO_AUTO") {
    const c = CATEGORY[story.category as keyof typeof CATEGORY] ?? CATEGORY.MAINBOARD;
    return { title: `${story.name} IPO`, label: c.label, tone: c.tone, light: c.light, aria: `${story.name} IPO Web Story`, alt: `${story.name} IPO Web Story poster` };
  }
  const o = OTHER[type];
  return { title: story.name, label: story.category, tone: o.tone, light: o.light, aria: `${story.name}: Web Story`, alt: `${story.name}: Web Story poster` };
}
const published = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

/**
 * A published Web Story: poster, IPO name (Mainboard/SME colour), category, publication date and a
 * "Web Story" marker. Stories are AMP pages outside the Next.js app, so a plain link is used.
 */
export function WebStoryCard({ story, tone = "dark" }: { story: WebStory; tone?: "dark" | "light" }) {
  const category = look(story);
  const light = tone === "light";
  return (
    <a href={story.url} className="group flex w-36 shrink-0 flex-col gap-1.5 sm:w-44" aria-label={`${category.aria}, published ${published(story.publishedAt)}`}>
      <span className={`relative block aspect-[3/4] overflow-hidden rounded-xl border ${light ? "border-neutral-200 bg-neutral-100" : "border-slate-700 bg-slate-950"}`}>
        {/* Posters are already served by Cloudinary's CDN at the right size, so Next.js does not re-optimise them. */}
        <Image src={story.poster} alt={category.alt} fill sizes="176px" unoptimized className="object-cover transition group-hover:scale-[1.03]" />
        <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-[#fff]">▶ Web Story</span>
      </span>
      <span className={`line-clamp-2 text-sm font-black leading-snug group-hover:underline ${light ? category.light : category.tone}`}>{category.title}</span>
      <span className={`text-xs font-bold ${light ? "text-neutral-500" : "text-slate-400"}`}>{category.label} · <time dateTime={story.publishedAt}>{published(story.publishedAt)}</time></span>
    </a>
  );
}

/** Web Story section for an IPO detail page: its IPO story and related News stories (hidden when there are none). */
export function IPOWebStory({ stories, ipoName }: { stories: WebStory[]; ipoName: string }) {
  if (!stories.length) return null;
  return (
    <section aria-labelledby="ipo-web-story" className="mt-8 rounded-3xl border border-slate-800 bg-slate-950 p-7 max-sm:p-4">
      <h2 id="ipo-web-story" className="text-2xl font-black text-green-400">{ipoName} IPO Web {stories.length > 1 ? "Stories" : "Story"}</h2>
      <p className="mt-2 text-sm text-slate-400">{stories.some((s) => storyTypeOfCard(s) === "IPO_AUTO") ? "Price band, dates, subscription and allotment in a quick 6-slide story." : "Quick visual stories about this IPO."}</p>
      <div className="mt-4 flex gap-4 overflow-x-auto pb-2">{stories.map((s) => <WebStoryCard key={s.slug} story={s} />)}</div>
    </section>
  );
}

/** Horizontal row of published stories (hidden when there are none). Used on homepage, Market News and Upcoming IPOs. */
export function LatestWebStories({ stories, title = "Latest Web Stories", tone = "dark" }: { stories: WebStory[]; title?: string; tone?: "dark" | "light" }) {
  if (!stories.length) return null;
  return (
    <section aria-labelledby="latest-web-stories" className="min-w-0">
      <h2 id="latest-web-stories" className={`text-xl font-black ${tone === "light" ? "text-neutral-900" : "text-green-400"}`}>{title}</h2>
      <div className="mt-3 flex gap-4 overflow-x-auto overscroll-x-contain pb-2">{stories.map((s) => <WebStoryCard key={s.slug} story={s} tone={tone} />)}</div>
    </section>
  );
}
