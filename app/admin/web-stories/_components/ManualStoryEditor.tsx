"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { StorySummary } from "@/lib/webStoryStore/model";
import { assessImage, MANUAL_CATEGORIES, MANUAL_LIMITS, type ManualContent, type StoryImage } from "@/lib/webStoryStore/storyTypes";
import { PublishPanel } from "./PublishPanel";
import { useStoriesApi } from "./StoriesShell";
import { fitPreviewUrl, thumbUrl, uploadStoryImage } from "./storyUpload";

export type AdminContentStory = StorySummary & { content: unknown; publishedContent: unknown; posterUrl: string | null; relatedIpo: { id: string; slug: string; name: string } | null };
type Notice = { ok: boolean; text: string; issues?: string[] } | null;
type Progress = { name: string; pct: number; error?: string };
const input = "mt-1 w-full rounded-xl border border-neutral-300 bg-[#fff] px-3 py-2 text-sm";
const card = "rounded-2xl border border-neutral-200 bg-[#fff] p-5";
const small = "rounded-lg border border-neutral-300 px-2 py-1 text-xs font-bold text-neutral-700 hover:bg-neutral-100 disabled:opacity-40";

function Count({ value, max }: { value: string; max: number }) {
  return <span className={`text-xs ${value.length > max ? "font-bold text-rose-700" : "text-neutral-400"}`}>{value.length}/{max}</span>;
}

/** Full-screen 9:16 preview of one slide exactly as Fit/Crop will show it. */
function SlidePreview({ image, n, onClose }: { image: StoryImage; n: number; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={`Slide ${n} preview`} className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4" onClick={onClose}>
      <div className="relative aspect-[9/16] h-[min(86vh,900px)] max-w-full overflow-hidden rounded-2xl bg-slate-900" onClick={(e) => e.stopPropagation()}>
        {/* eslint-disable-next-line @next/next/no-img-element -- admin preview of a Cloudinary display version */}
        {image.fit === "contain" ? <img src={thumbUrl(image.url, 270, 480)} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover blur-xl" /> : null}
        {/* eslint-disable-next-line @next/next/no-img-element -- admin preview of a Cloudinary display version */}
        <img src={fitPreviewUrl(image)} alt={image.alt ?? `Slide ${n}`} className={`absolute inset-0 h-full w-full ${image.fit === "contain" ? "object-contain" : "object-cover"}`} />
        <span className="absolute left-3 top-3 rounded-full bg-black/70 px-2 py-0.5 text-xs font-black text-[#fff]">Slide {n} · {image.fit === "contain" ? "Fit" : "Crop"}</span>
        <button type="button" onClick={onClose} aria-label="Close preview" className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/70 text-lg font-black text-[#fff]">×</button>
      </div>
    </div>
  );
}

/**
 * Manual Image-Only story: upload 1–20 images (one per slide), arrange, add story-level metadata, preview,
 * validate and publish. No IPO record, article or slide text is required.
 */
export function ManualStoryEditor({ id, initial }: { id: string; initial: AdminContentStory }) {
  const api = useStoriesApi();
  const [story, setStory] = useState(initial);
  const [c, setC] = useState<ManualContent>(initial.content as ManualContent);
  const [slug, setSlug] = useState(initial.slug);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState<Progress[]>([]);
  const [previewKey, setPreviewKey] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const latest = useRef(c);
  useEffect(() => { latest.current = c; }, [c]);

  const set = <K extends keyof ManualContent>(k: K, v: ManualContent[K]) => setC((x) => ({ ...x, [k]: v }));
  const setSlide = (i: number, patch: Partial<StoryImage>) => setC((x) => ({ ...x, slides: x.slides.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));

  async function save(content: ManualContent = latest.current, quiet = false) {
    setBusy("save"); if (!quiet) setNotice(null);
    const r = await api<{ story: AdminContentStory; message: string }>(`/api/admin/web-stories/${id}`, { method: "PATCH", body: { fields: { slug, content } } });
    setBusy("");
    if (!r.ok) { setNotice({ ok: false, text: r.message, issues: r.issues }); return false; }
    setStory(r.data.story); setC(r.data.story.content as ManualContent); setSlug(r.data.story.slug); setPreviewKey((k) => k + 1);
    if (!quiet) setNotice({ ok: true, text: r.data.message });
    return true;
  }

  /** Uploads files one after another (progress per file), then saves the draft so no upload is left unattached. */
  async function addFiles(files: File[], replaceIndex: number | null = null) {
    if (!files.length || busy) return;
    const room = replaceIndex === null ? MANUAL_LIMITS.maxSlides - latest.current.slides.length : 1;
    const accepted = files.slice(0, Math.max(0, room));
    const skipped = files.length - accepted.length;
    if (!accepted.length) { setNotice({ ok: false, text: `A story can have at most ${MANUAL_LIMITS.maxSlides} images.` }); return; }
    setBusy("upload"); setNotice(null);
    setProgress(accepted.map((f) => ({ name: f.name, pct: 0 })));
    const added: StoryImage[] = [], warnings: string[] = [], errors: string[] = [];
    for (const [n, file] of accepted.entries()) {
      const out = await uploadStoryImage(api, "manual", file, id, (pct) => setProgress((p) => p.map((x, j) => (j === n ? { ...x, pct } : x))));
      if (out.ok) { added.push(out.image); if (out.warning) warnings.push(out.warning); setProgress((p) => p.map((x, j) => (j === n ? { ...x, pct: 100 } : x))); }
      else { errors.push(out.message); setProgress((p) => p.map((x, j) => (j === n ? { ...x, error: out.message } : x))); }
    }
    setBusy("");
    if (added.length) {
      const cur = latest.current;
      const slides = replaceIndex === null ? [...cur.slides, ...added] : cur.slides.map((s, j) => (j === replaceIndex ? { ...added[0], alt: s.alt } : s));
      const next = { ...cur, slides };
      setC(next);
      await save(next, true);
    }
    const lines = [...errors, ...warnings, ...(skipped ? [`${skipped} file(s) not added: the limit is ${MANUAL_LIMITS.maxSlides} images.`] : [])];
    setNotice({ ok: errors.length === 0, text: added.length ? `${replaceIndex === null ? `${added.length} image(s) added` : "Image replaced"} and draft saved.${warnings.length ? " Check the Fit/Crop choice for images that are not 9:16." : ""}` : "No image was added.", issues: lines.length ? lines : undefined });
    setTimeout(() => setProgress([]), 2500);
  }

  function move(from: number, to: number) {
    setC((x) => {
      if (to < 0 || to >= x.slides.length || from === to) return x;
      const slides = [...x.slides];
      const [m] = slides.splice(from, 1);
      slides.splice(to, 0, m);
      const cover = x.slides[x.coverIndex];
      return { ...x, slides, coverIndex: Math.max(0, slides.indexOf(cover)) };
    });
  }
  function remove(i: number) {
    if (!window.confirm(`Remove slide ${i + 1} from this story? (The image file stays in storage.)`)) return;
    setC((x) => {
      const slides = x.slides.filter((_, j) => j !== i);
      const coverIndex = x.coverIndex === i ? 0 : x.coverIndex > i ? x.coverIndex - 1 : x.coverIndex;
      return { ...x, slides, coverIndex: slides.length ? Math.min(coverIndex, slides.length - 1) : 0 };
    });
  }

  async function unpublish() {
    if (!window.confirm("Unpublish this story? It will be removed from public pages and the sitemap at once.")) return;
    setBusy("unpublish"); setNotice(null);
    const r = await api<{ story: AdminContentStory; message: string }>(`/api/admin/web-stories/${id}/actions`, { method: "POST", body: { action: "unpublish" } });
    setBusy("");
    if (r.ok) { setStory(r.data.story); setNotice({ ok: true, text: r.data.message }); } else setNotice({ ok: false, text: r.message, issues: r.issues });
  }

  const field = (label: string, el: React.ReactNode, extra?: React.ReactNode) => <label className="block text-sm font-bold text-neutral-800"><span className="flex justify-between gap-2"><span>{label}</span>{extra}</span>{el}</label>;
  const full = c.slides.length >= MANUAL_LIMITS.maxSlides;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/admin/web-stories" className="text-sm font-semibold text-emerald-800">← All stories</Link>
          <h1 className="mt-1 text-2xl font-black">{c.title || "Untitled"} · Image Story</h1>
          <p className="text-sm text-neutral-600">
            <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-black text-violet-900">Manual Image</span>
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

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <section className={card} aria-labelledby="manual-images">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="manual-images" className="text-lg font-black">1 · Images ({c.slides.length}/{MANUAL_LIMITS.maxSlides})</h2>
              <p className="text-xs text-neutral-500">Each image is one slide. JPG, PNG or WebP · 9:16 (1080×1920) recommended · at least 720px short side.</p>
            </div>
            <label
              onDragOver={(e) => { e.preventDefault(); if (!full) setDropActive(true); }}
              onDragLeave={() => setDropActive(false)}
              onDrop={(e) => { e.preventDefault(); setDropActive(false); if (drag === null) addFiles([...e.dataTransfer.files]); }}
              className={`mt-3 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-8 text-center text-sm transition ${dropActive ? "border-emerald-500 bg-emerald-50" : "border-neutral-300 bg-neutral-50"} ${full || busy ? "cursor-not-allowed opacity-60" : ""}`}
            >
              <span className="text-base font-black text-neutral-800">{full ? "Maximum of 20 images reached" : "Drop images here or choose files"}</span>
              <span className="mt-1 text-xs text-neutral-500">Select several at once. Images are uploaded in this order and can be rearranged.</span>
              <input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={full || Boolean(busy)} onChange={(e) => { addFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
            </label>
            {progress.length ? (
              <ul className="mt-3 space-y-1.5 text-xs" aria-live="polite">{progress.map((p, i) => (
                <li key={`${p.name}-${i}`}><div className="flex justify-between gap-2"><span className="truncate font-semibold">{p.name}</span><span className={p.error ? "text-rose-700" : "text-neutral-500"}>{p.error ? "Failed" : `${p.pct}%`}</span></div><div className="mt-0.5 h-1.5 rounded bg-neutral-200"><div className={`h-1.5 rounded ${p.error ? "bg-rose-500" : "bg-emerald-600"}`} style={{ width: `${p.error ? 100 : p.pct}%` }} /></div></li>
              ))}</ul>
            ) : null}

            {c.slides.length ? (
              <ol className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                {c.slides.map((s, i) => {
                  const a = assessImage(s.width, s.height);
                  return (
                    <li key={`${s.publicId}-${i}`} draggable onDragStart={() => setDrag(i)} onDragEnd={() => setDrag(null)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (drag !== null) move(drag, i); setDrag(null); }}
                      className={`rounded-xl border bg-[#fff] p-2 ${drag === i ? "border-emerald-500 opacity-60" : "border-neutral-200"}`}>
                      <div className="flex items-center justify-between text-xs font-black"><span className="cursor-grab select-none" title="Drag to reorder">⋮⋮ Slide {i + 1}</span>{c.coverIndex === i ? <span className="rounded-full bg-emerald-100 px-1.5 text-emerald-900">Cover</span> : null}</div>
                      <button type="button" onClick={() => setPreview(i)} className="relative mt-1.5 block aspect-[9/16] w-full overflow-hidden rounded-lg bg-slate-900" aria-label={`Preview slide ${i + 1}`}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- Cloudinary thumbnail in the admin */}
                        <img src={fitPreviewUrl(s)} alt="" className={`h-full w-full ${s.fit === "contain" ? "object-contain" : "object-cover"}`} loading="lazy" />
                      </button>
                      <p className="mt-1 text-[11px] text-neutral-500">{s.width}×{s.height}{a.isPortrait916 ? " · 9:16" : ""}</p>
                      {!a.isPortrait916 ? (
                        <div className="mt-1 rounded-lg bg-amber-50 p-1.5 text-[11px] text-amber-900" role="group" aria-label={`Slide ${i + 1} framing`}>
                          Not 9:16.{" "}
                          <label className="mr-2 inline-flex items-center gap-1"><input type="radio" name={`fit-${i}`} checked={s.fit === "contain"} onChange={() => setSlide(i, { fit: "contain" })} />Fit (whole image)</label>
                          <label className="inline-flex items-center gap-1"><input type="radio" name={`fit-${i}`} checked={s.fit === "cover"} onChange={() => setSlide(i, { fit: "cover" })} />Crop (fill)</label>
                        </div>
                      ) : null}
                      <input value={s.alt ?? ""} maxLength={MANUAL_LIMITS.alt} onChange={(e) => setSlide(i, { alt: e.target.value || null })} placeholder="Image description (optional)" aria-label={`Slide ${i + 1} image description`} className="mt-1.5 w-full rounded-lg border border-neutral-300 px-2 py-1 text-xs" />
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        <button type="button" className={small} disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Move slide ${i + 1} earlier`}>←</button>
                        <button type="button" className={small} disabled={i === c.slides.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move slide ${i + 1} later`}>→</button>
                        <button type="button" className={small} disabled={c.coverIndex === i} onClick={() => set("coverIndex", i)}>Cover</button>
                        <label className={`${small} cursor-pointer`}>Replace<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={Boolean(busy)} onChange={(e) => { const f = e.target.files?.[0]; if (f) addFiles([f], i); e.target.value = ""; }} /></label>
                        <button type="button" className={`${small} text-rose-700`} onClick={() => remove(i)}>Remove</button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : <p className="mt-4 text-sm text-neutral-500">No images yet. Upload at least one image to create the story.</p>}
          </section>

          <section className={`${card} grid gap-4 sm:grid-cols-2`} aria-labelledby="manual-meta">
            <h2 id="manual-meta" className="text-lg font-black sm:col-span-2">2 · Story details</h2>
            <div className="sm:col-span-2">{field("Story title *", <input value={c.title} onChange={(e) => set("title", e.target.value)} className={input} />, <Count value={c.title} max={MANUAL_LIMITS.title} />)}</div>
            {field("Category *", <select value={c.category} onChange={(e) => set("category", e.target.value)} className={input}>{MANUAL_CATEGORIES.map((x) => <option key={x}>{x}</option>)}</select>)}
            {field("URL slug", <input value={slug} disabled={story.wasPublished} onChange={(e) => setSlug(e.target.value)} className={input} />, story.wasPublished ? <span className="text-xs text-neutral-400">locked after publishing</span> : null)}
            <div className="sm:col-span-2">{field("Short description (optional, recommended)", <textarea rows={2} value={c.description ?? ""} onChange={(e) => set("description", e.target.value || null)} className={input} />, <Count value={c.description ?? ""} max={MANUAL_LIMITS.description} />)}</div>
            {field("Destination URL (optional, last slide)", <input value={c.destinationUrl ?? ""} placeholder="https://ipoweb.in/…" onChange={(e) => set("destinationUrl", e.target.value || null)} className={input} />)}
            {field("Destination button label", <input value={c.destinationLabel ?? ""} placeholder="Read more" onChange={(e) => set("destinationLabel", e.target.value || null)} className={input} />, <Count value={c.destinationLabel ?? ""} max={MANUAL_LIMITS.ctaLabel} />)}
            <div className="sm:col-span-2">{field("SEO title", <input value={c.seoTitle ?? ""} placeholder="Uses the story title" onChange={(e) => set("seoTitle", e.target.value || null)} className={input} />, <Count value={c.seoTitle ?? ""} max={MANUAL_LIMITS.seoTitle} />)}</div>
            <div className="sm:col-span-2">{field("SEO description", <textarea rows={2} value={c.seoDescription ?? ""} placeholder="Uses the short description" onChange={(e) => set("seoDescription", e.target.value || null)} className={input} />, <Count value={c.seoDescription ?? ""} max={MANUAL_LIMITS.seoDescription} />)}</div>
          </section>

          <PublishPanel<AdminContentStory> id={id} type="MANUAL_IMAGE" isPublished={story.status === "published"} beforeCheck={() => save(latest.current, true)} onPublished={(s, message) => { setStory(s); setNotice({ ok: true, text: message }); setPreviewKey((k) => k + 1); }} />
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <div className={card}>
            <h2 className="text-base font-black">Story preview (saved draft)</h2>
            <p className="text-xs text-neutral-500">Noindex preview. Tap the right/left side to move between slides.</p>
            <iframe key={previewKey} title="Story preview" src={`/api/admin/web-stories/${id}/preview`} className="mt-3 aspect-[9/16] w-full rounded-xl border border-neutral-200" />
          </div>
        </aside>
      </div>
      {preview !== null && c.slides[preview] ? <SlidePreview image={c.slides[preview]} n={preview + 1} onClose={() => setPreview(null)} /> : null}
    </div>
  );
}
