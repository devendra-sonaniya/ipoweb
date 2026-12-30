"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { assessImage, NEWS_CATEGORIES, NEWS_LIMITS, type NewsContent, type NewsSlide, type StoryImage } from "@/lib/webStoryStore/storyTypes";
import type { AdminContentStory } from "./ManualStoryEditor";
import { PublishPanel } from "./PublishPanel";
import { useStoriesApi } from "./StoriesShell";
import { fitPreviewUrl, uploadStoryImage } from "./storyUpload";

type Notice = { ok: boolean; text: string; issues?: string[] } | null;
type IpoOption = { id: string; name: string; slug: string };
const input = "mt-1 w-full rounded-xl border border-neutral-300 bg-[#fff] px-3 py-2 text-sm";
const card = "rounded-2xl border border-neutral-200 bg-[#fff] p-5";
const small = "rounded-lg border border-neutral-300 px-2 py-1 text-xs font-bold text-neutral-700 hover:bg-neutral-100 disabled:opacity-40";

function Count({ value, max }: { value: string; max: number }) {
  return <span className={`text-xs ${value.length > max ? "font-bold text-rose-700" : "text-neutral-400"}`}>{value.length}/{max}</span>;
}

/** Image chooser for the cover or a slide: upload with progress, Fit/Crop for non-9:16, remove. */
function ImageField({ label, image, busy, onUpload, onChange }: { label: string; image: StoryImage | null; busy: boolean; onUpload: (file: File) => void; onChange: (img: StoryImage | null) => void }) {
  const a = image ? assessImage(image.width, image.height) : null;
  return (
    <div className="flex flex-wrap items-start gap-3 text-sm">
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- Cloudinary thumbnail in the admin
        <img src={fitPreviewUrl(image)} alt="" className={`aspect-[9/16] w-20 rounded-lg bg-slate-900 ${image.fit === "contain" ? "object-contain" : "object-cover"}`} />
      ) : <span className="grid aspect-[9/16] w-20 place-items-center rounded-lg bg-neutral-100 text-center text-[11px] text-neutral-500">No image</span>}
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="font-bold">{label}</p>
        {image ? <p className="text-xs text-neutral-500">{image.width}×{image.height}{a?.isPortrait916 ? " · 9:16" : ""}</p> : null}
        {image && a && !a.isPortrait916 ? (
          <div className="text-xs text-amber-900" role="group" aria-label={`${label} framing`}>
            Not 9:16:{" "}
            <label className="mr-2 inline-flex items-center gap-1"><input type="radio" checked={image.fit === "contain"} onChange={() => onChange({ ...image, fit: "contain" })} />Fit</label>
            <label className="inline-flex items-center gap-1"><input type="radio" checked={image.fit === "cover"} onChange={() => onChange({ ...image, fit: "cover" })} />Crop</label>
          </div>
        ) : null}
        {image ? <input value={image.alt ?? ""} onChange={(e) => onChange({ ...image, alt: e.target.value || null })} placeholder="Image description (recommended)" className="w-full rounded-lg border border-neutral-300 px-2 py-1 text-xs" aria-label={`${label} description`} /> : null}
        <div className="flex gap-1.5">
          <label className={`${small} cursor-pointer`}>{image ? "Replace" : "Upload image"}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = ""; }} /></label>
          {image ? <button type="button" className={`${small} text-rose-700`} onClick={() => onChange(null)}>Remove</button> : null}
        </div>
      </div>
    </div>
  );
}

/** News story: cover, key-point slides and a source slide. No IPO or Market News record is required. */
export function NewsStoryEditor({ id, initial }: { id: string; initial: AdminContentStory }) {
  const api = useStoriesApi();
  const [story, setStory] = useState(initial);
  const [c, setC] = useState<NewsContent>(initial.content as NewsContent);
  const [slug, setSlug] = useState(initial.slug);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState("");
  const [pct, setPct] = useState<number | null>(null);
  const [previewKey, setPreviewKey] = useState(0);
  const [ipos, setIpos] = useState<IpoOption[]>([]);
  const [ipoQuery, setIpoQuery] = useState("");
  const [relatedIpo, setRelatedIpo] = useState(initial.relatedIpo);
  const latest = useRef(c);
  useEffect(() => { latest.current = c; }, [c]);

  useEffect(() => {
    let active = true;
    api<Array<{ id?: string; name?: string; slug?: string }>>("/api/ipos").then((r) => {
      if (active && r.ok && Array.isArray(r.data)) setIpos(r.data.filter((i) => i.id && i.name && i.slug).map((i) => ({ id: i.id!, name: i.name!.trim(), slug: i.slug! })));
    });
    return () => { active = false; };
  }, [api]);
  const matches = useMemo(() => { const q = ipoQuery.trim().toLowerCase(); return q ? ipos.filter((i) => i.name.toLowerCase().includes(q)).slice(0, 6) : []; }, [ipos, ipoQuery]);

  const set = <K extends keyof NewsContent>(k: K, v: NewsContent[K]) => setC((x) => ({ ...x, [k]: v }));
  const setSlide = (i: number, patch: Partial<NewsSlide>) => setC((x) => ({ ...x, slides: x.slides.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const moveSlide = (from: number, to: number) => setC((x) => { if (to < 0 || to >= x.slides.length) return x; const slides = [...x.slides]; const [m] = slides.splice(from, 1); slides.splice(to, 0, m); return { ...x, slides }; });

  async function save(content: NewsContent = latest.current, quiet = false) {
    setBusy("save"); if (!quiet) setNotice(null);
    const r = await api<{ story: AdminContentStory; message: string }>(`/api/admin/web-stories/${id}`, { method: "PATCH", body: { fields: { slug, content } } });
    setBusy("");
    if (!r.ok) { setNotice({ ok: false, text: r.message, issues: r.issues }); return false; }
    setStory(r.data.story); setC(r.data.story.content as NewsContent); setSlug(r.data.story.slug); setRelatedIpo(r.data.story.relatedIpo); setPreviewKey((k) => k + 1);
    if (!quiet) setNotice({ ok: true, text: r.data.message });
    return true;
  }

  /** Upload, then save at once (the image is attached to the draft; no unattached upload is left behind). */
  async function upload(file: File, apply: (img: StoryImage, cur: NewsContent) => NewsContent) {
    setBusy("upload"); setNotice(null); setPct(0);
    const out = await uploadStoryImage(api, "news", file, id, setPct);
    setBusy(""); setPct(null);
    if (!out.ok) { setNotice({ ok: false, text: out.message }); return; }
    const next = apply(out.image, latest.current);
    setC(next);
    if (await save(next, true)) setNotice({ ok: true, text: `Image uploaded and draft saved.${out.warning ? ` ${out.warning}` : ""}` });
  }

  async function unpublish() {
    if (!window.confirm("Unpublish this story? It will be removed from public pages and the sitemap at once.")) return;
    setBusy("unpublish"); setNotice(null);
    const r = await api<{ story: AdminContentStory; message: string }>(`/api/admin/web-stories/${id}/actions`, { method: "POST", body: { action: "unpublish" } });
    setBusy("");
    if (r.ok) { setStory(r.data.story); setNotice({ ok: true, text: r.data.message }); } else setNotice({ ok: false, text: r.message, issues: r.issues });
  }

  const field = (label: string, el: React.ReactNode, extra?: React.ReactNode) => <label className="block text-sm font-bold text-neutral-800"><span className="flex justify-between gap-2"><span>{label}</span>{extra}</span>{el}</label>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/admin/web-stories" className="text-sm font-semibold text-emerald-800">← All stories</Link>
          <h1 className="mt-1 text-2xl font-black">{c.headline || "Untitled"} · News Story</h1>
          <p className="text-sm text-neutral-600">
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-black text-emerald-900">News</span>
            <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-black ${story.status === "published" ? "bg-emerald-100 text-emerald-900" : "bg-neutral-100 text-neutral-700"}`}>{story.status === "published" ? "Published" : story.wasPublished ? "Unpublished" : "Draft"}</span>
            {story.hasUnpublishedChanges ? <span className="ml-2 text-xs font-semibold text-amber-700">Saved changes are not yet published</span> : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => save()} disabled={Boolean(busy)} className="rounded-xl border border-neutral-300 bg-[#fff] px-4 py-2 text-sm font-black disabled:opacity-50">{busy === "save" ? "Saving…" : "Save draft"}</button>
          <a href={`/api/admin/web-stories/${id}/preview`} target="_blank" rel="noopener" className="rounded-xl border border-neutral-300 bg-[#fff] px-4 py-2 text-sm font-black">Preview ↗</a>
          {story.status === "published" ? <button type="button" onClick={unpublish} disabled={Boolean(busy)} className="rounded-xl border border-rose-300 bg-[#fff] px-4 py-2 text-sm font-black text-rose-700 disabled:opacity-50">Unpublish</button> : null}
          {story.status === "published" ? <a href={`/web-stories/${story.slug}`} target="_blank" rel="noopener" className="rounded-xl border border-neutral-300 bg-[#fff] px-4 py-2 text-sm font-black">View published ↗</a> : null}
        </div>
      </div>

      {notice ? (
        <div role="status" className={`rounded-xl px-4 py-3 text-sm font-semibold ring-1 ${notice.ok ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : "bg-rose-50 text-rose-800 ring-rose-200"}`}>
          {notice.text}
          {notice.issues?.length ? <ul className="mt-2 list-disc pl-5 font-normal">{notice.issues.map((i) => <li key={i}>{i}</li>)}</ul> : null}
        </div>
      ) : null}
      {pct !== null ? <div className="h-2 rounded bg-neutral-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress"><div className="h-2 rounded bg-emerald-600" style={{ width: `${pct}%` }} /></div> : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <section className={`${card} grid gap-4 sm:grid-cols-2`} aria-labelledby="news-basics">
            <div className="sm:col-span-2"><h2 id="news-basics" className="text-lg font-black">1 · The news</h2><p className="text-xs text-neutral-500">Write only what the cited source reports. Never add figures, dates, quotes or events that are not in the source.</p></div>
            <div className="sm:col-span-2">{field("Headline *", <input value={c.headline} onChange={(e) => set("headline", e.target.value)} className={input} />, <Count value={c.headline} max={NEWS_LIMITS.headline} />)}</div>
            <div className="sm:col-span-2">{field("Short summary * (cover slide)", <textarea rows={3} value={c.summary} onChange={(e) => set("summary", e.target.value)} className={input} />, <Count value={c.summary} max={NEWS_LIMITS.summary} />)}</div>
            {field("Category *", <select value={c.category} onChange={(e) => set("category", e.target.value)} className={input}>{NEWS_CATEGORIES.map((x) => <option key={x}>{x}</option>)}</select>)}
            {field("Publication date * (by the source)", <input type="date" value={c.publicationDate} onChange={(e) => set("publicationDate", e.target.value)} className={input} />)}
            {field("News source *", <input value={c.sourceName} placeholder="e.g. NSE, SEBI, company filing" onChange={(e) => set("sourceName", e.target.value)} className={input} />, <Count value={c.sourceName} max={NEWS_LIMITS.sourceName} />)}
            {field("Source URL * (original source)", <input value={c.sourceUrl} placeholder="https://…" onChange={(e) => set("sourceUrl", e.target.value)} className={input} />)}
            <div className="sm:col-span-2">{field("Related Market News article (optional)", <input value={c.relatedNewsUrl ?? ""} placeholder="https://ipoweb.in/market-news/…" onChange={(e) => set("relatedNewsUrl", e.target.value || null)} className={input} />)}</div>
            <div className="sm:col-span-2 text-sm">
              <p className="font-bold">Related IPO (optional)</p>
              {relatedIpo || c.relatedIpoId ? (
                <p className="mt-1 flex flex-wrap items-center gap-2">{relatedIpo ? <span>{relatedIpo.name} · /ipo/{relatedIpo.slug}</span> : <span className="text-neutral-500">Selected (save to confirm)</span>}<button type="button" className={`${small} text-rose-700`} onClick={() => { set("relatedIpoId", null); setRelatedIpo(null); }}>Remove</button></p>
              ) : (
                <>
                  <input value={ipoQuery} onChange={(e) => setIpoQuery(e.target.value)} placeholder="Search IPO by name…" aria-label="Search related IPO" className={input} />
                  {matches.length ? <ul className="mt-1 divide-y divide-neutral-100 rounded-xl border border-neutral-200">{matches.map((i) => <li key={i.id}><button type="button" className="w-full px-3 py-1.5 text-left hover:bg-neutral-50" onClick={() => { set("relatedIpoId", i.id); setRelatedIpo({ id: i.id, name: i.name, slug: i.slug }); setIpoQuery(""); }}>{i.name} <span className="text-xs text-neutral-500">/ipo/{i.slug}</span></button></li>)}</ul> : null}
                </>
              )}
            </div>
            <div className="sm:col-span-2"><ImageField label="Cover image * (relevant to the news)" image={c.cover} busy={Boolean(busy)} onUpload={(f) => upload(f, (img, cur) => ({ ...cur, cover: { ...img, alt: cur.cover?.alt ?? null } }))} onChange={(img) => set("cover", img)} /></div>
          </section>

          <section className={card} aria-labelledby="news-slides">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="news-slides" className="text-lg font-black">2 · Key points ({c.slides.length}/{NEWS_LIMITS.maxSlides})</h2>
              <p className="text-xs text-neutral-500">Slide 1 is the cover; the last slide credits the source automatically. One short point per slide.</p>
            </div>
            <ol className="mt-3 space-y-4">
              {c.slides.map((s, i) => (
                <li key={i} className="rounded-xl border border-neutral-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-black">Slide {i + 2}</p><div className="flex gap-1"><button type="button" className={small} disabled={i === 0} onClick={() => moveSlide(i, i - 1)} aria-label={`Move slide ${i + 2} up`}>↑</button><button type="button" className={small} disabled={i === c.slides.length - 1} onClick={() => moveSlide(i, i + 1)} aria-label={`Move slide ${i + 2} down`}>↓</button><button type="button" className={`${small} text-rose-700`} onClick={() => { if (window.confirm(`Remove slide ${i + 2}?`)) setC((x) => ({ ...x, slides: x.slides.filter((_, j) => j !== i) })); }}>Remove</button></div></div>
                  <div className="mt-2 grid gap-3">
                    {field("Heading *", <input value={s.heading} onChange={(e) => setSlide(i, { heading: e.target.value })} className={input} />, <Count value={s.heading} max={NEWS_LIMITS.heading} />)}
                    {field("Text *", <textarea rows={3} value={s.text} onChange={(e) => setSlide(i, { text: e.target.value })} className={input} />, <Count value={s.text} max={NEWS_LIMITS.text} />)}
                    <ImageField label="Slide image (optional; default: IPOWEB background)" image={s.image} busy={Boolean(busy)} onUpload={(f) => upload(f, (img, cur) => ({ ...cur, slides: cur.slides.map((x, j) => (j === i ? { ...x, image: img } : x)) }))} onChange={(img) => setSlide(i, { image: img })} />
                  </div>
                </li>
              ))}
            </ol>
            <button type="button" className="mt-3 rounded-xl border border-neutral-300 px-4 py-2 text-sm font-black disabled:opacity-40" disabled={c.slides.length >= NEWS_LIMITS.maxSlides} onClick={() => set("slides", [...c.slides, { heading: "", text: "", image: null }])}>+ Add key point slide</button>
          </section>

          <section className={`${card} grid gap-4 sm:grid-cols-2`} aria-labelledby="news-seo">
            <h2 id="news-seo" className="text-lg font-black sm:col-span-2">3 · SEO</h2>
            {field("URL slug", <input value={slug} disabled={story.wasPublished} onChange={(e) => setSlug(e.target.value)} className={input} />, story.wasPublished ? <span className="text-xs text-neutral-400">locked after publishing</span> : null)}
            {field("SEO title", <input value={c.seoTitle ?? ""} placeholder="Uses the headline" onChange={(e) => set("seoTitle", e.target.value || null)} className={input} />, <Count value={c.seoTitle ?? ""} max={NEWS_LIMITS.seoTitle} />)}
            <div className="sm:col-span-2">{field("SEO description", <textarea rows={2} value={c.seoDescription ?? ""} placeholder="Uses the summary" onChange={(e) => set("seoDescription", e.target.value || null)} className={input} />, <Count value={c.seoDescription ?? ""} max={NEWS_LIMITS.seoDescription} />)}</div>
          </section>

          <PublishPanel<AdminContentStory> id={id} type="NEWS" isPublished={story.status === "published"} beforeCheck={() => save(latest.current, true)} onPublished={(s, message) => { setStory(s); setNotice({ ok: true, text: message }); setPreviewKey((k) => k + 1); }} />
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <div className={card}>
            <h2 className="text-base font-black">Story preview (saved draft)</h2>
            <p className="text-xs text-neutral-500">Noindex preview. Tap the right/left side to move between slides.</p>
            <iframe key={previewKey} title="Story preview" src={`/api/admin/web-stories/${id}/preview`} className="mt-3 aspect-[9/16] w-full rounded-xl border border-neutral-200" />
          </div>
        </aside>
      </div>
    </div>
  );
}
