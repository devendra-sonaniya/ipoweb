"use client";

import Link from "next/link";
import { useState } from "react";
import type { StoryInput, StorySummary } from "@/lib/webStoryStore/model";
import { useStoriesApi } from "./StoriesShell";
import { PublishPanel } from "./PublishPanel";

type SlideDefault = { kicker: string; heading: string; text: string; cta_label: string; cta_href: string };
export type AdminIpoStory = StorySummary & { input: StoryInput; posterUrl: string | null; slideIds: string[]; defaults: SlideDefault[] };
type AdminStory = AdminIpoStory;
type Slide = { kicker: string; heading: string; text: string; cta_label: string; cta_href: string; background: string };

const SLIDE_TITLES = ["1 · Headline & introduction", "2 · Company business & overview", "3 · Price band, lot size & minimum investment", "4 · GMP & subscription", "5 · Dates & allotment", "6 · Summary, disclaimer & CTA"];
const LIMITS = { kicker: 40, heading: 80, text: 300, cta: 40, overview: 420, headline: 90, seoTitle: 110, seoDescription: 300 };
const input = "mt-1 w-full rounded-xl border border-neutral-300 bg-[#fff] px-3 py-2 text-sm";
const card = "rounded-2xl border border-neutral-200 bg-[#fff] p-5";

/** Editable form state: strings only; converted to the store's types on save (blank = not available). */
function toForm(s: StoryInput) {
  return {
    slug: s.slug, category: s.category, headline: s.headline ?? "", seo_title: s.seo_title ?? "", seo_description: s.seo_description ?? "", overview: s.overview ?? "",
    exchange: s.exchange ?? "", bandMin: s.price_band ? String(s.price_band.min) : "", bandMax: s.price_band ? String(s.price_band.max) : "",
    lot: s.lot_size ? String(s.lot_size) : "", issue: s.issue_size_cr ? String(s.issue_size_cr) : "",
    gmp: s.gmp ? String(s.gmp.value) : "", gmpAsOf: s.gmp?.as_of ?? "", sub: s.subscription_total ? String(s.subscription_total.times) : "", subAsOf: s.subscription_total?.as_of ?? "",
    open: s.dates.open ?? "", close: s.dates.close ?? "", allotment: s.dates.allotment ?? "", refund: s.dates.refund ?? "", listing: s.dates.listing ?? "",
    allotmentUrl: s.allotment_url ?? "",
    slides: Array.from({ length: 6 }, (_, i): Slide => {
      const o = s.slides?.[i] ?? null;
      return { kicker: o?.kicker ?? "", heading: o?.heading ?? "", text: o?.text ?? "", cta_label: o?.cta_label ?? "", cta_href: o?.cta_href ?? "", background: o?.background ?? "" };
    }),
  };
}
type Form = ReturnType<typeof toForm>;
const num = (v: string) => (v.trim() === "" ? null : Number(v));
const orNull = (v: string) => (v.trim() === "" ? null : v.trim());

function toPatch(f: Form): Record<string, unknown> {
  const min = num(f.bandMin), max = num(f.bandMax);
  return {
    slug: f.slug, category: f.category, headline: orNull(f.headline), seo_title: orNull(f.seo_title), seo_description: orNull(f.seo_description), overview: orNull(f.overview),
    exchange: orNull(f.exchange), price_band: min === null && max === null ? null : { min: min ?? max, max: max ?? min },
    lot_size: num(f.lot), issue_size_cr: num(f.issue),
    gmp: num(f.gmp) === null ? null : { value: num(f.gmp), as_of: f.gmpAsOf.trim() },
    subscription_total: num(f.sub) === null ? null : { times: num(f.sub), as_of: orNull(f.subAsOf) },
    dates: { open: orNull(f.open), close: orNull(f.close), allotment: orNull(f.allotment), refund: orNull(f.refund), listing: orNull(f.listing) },
    allotment_url: orNull(f.allotmentUrl),
    slides: f.slides.some((s) => Object.values(s).some((v) => v.trim()))
      ? f.slides.map((s) => (Object.values(s).some((v) => v.trim()) ? Object.fromEntries(Object.entries(s).map(([k, v]) => [k, orNull(v)])) : null))
      : null,
  };
}

function Count({ value, max }: { value: string; max: number }) {
  return <span className={`text-xs ${value.length > max ? "font-bold text-rose-700" : "text-neutral-400"}`}>{value.length}/{max}</span>;
}

/** IPO Auto story editor (six slides from the verified IPO record). */
export function IpoStoryEditor({ id, initial }: { id: string; initial: AdminIpoStory }) {
  const api = useStoriesApi();
  const [story, setStory] = useState<AdminStory | null>(initial);
  const [form, setForm] = useState<Form | null>(() => toForm(initial.input));
  const [notice, setNotice] = useState<{ ok: boolean; text: string; issues?: string[] } | null>(null);
  const [busy, setBusy] = useState("");
  const [previewKey, setPreviewKey] = useState(0);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const setSlide = (i: number, k: keyof Slide, v: string) => setForm((f) => (f ? { ...f, slides: f.slides.map((s, j) => (j === i ? { ...s, [k]: v } : s)) } : f));

  async function save() {
    if (!form) return false;
    setBusy("save"); setNotice(null);
    const r = await api<{ story: AdminStory; message: string }>(`/api/admin/web-stories/${id}`, { method: "PATCH", body: { fields: toPatch(form) } });
    setBusy("");
    if (!r.ok) { setNotice({ ok: false, text: r.message, issues: r.issues }); return false; }
    setStory(r.data.story); setForm(toForm(r.data.story.input)); setNotice({ ok: true, text: r.data.message }); setPreviewKey((k) => k + 1);
    return true;
  }

  async function unpublish() {
    if (!window.confirm("Unpublish this story? It will be removed from public pages and the sitemap at once.")) return;
    setBusy("unpublish"); setNotice(null);
    const r = await api<{ story: AdminStory; message: string }>(`/api/admin/web-stories/${id}/actions`, { method: "POST", body: { action: "unpublish" } });
    setBusy("");
    if (r.ok) { setStory(r.data.story); setNotice({ ok: true, text: r.data.message }); }
    else setNotice({ ok: false, text: r.message, issues: r.issues });
  }

  async function upload(i: number, file: File) {
    setBusy(`upload-${i}`); setNotice(null);
    const sign = await api<{ uploadUrl: string; apiKey: string; allowed_formats: string; folder: string; timestamp: number; signature: string; maxBytes: number }>("/api/admin/web-stories/upload", { method: "POST", body: { action: "sign", kind: "background" } });
    if (!sign.ok) { setBusy(""); setNotice({ ok: false, text: sign.message }); return; }
    if (file.size > sign.data.maxBytes) { setBusy(""); setNotice({ ok: false, text: "Image is too large." }); return; }
    const fd = new FormData();
    fd.set("file", file); fd.set("api_key", sign.data.apiKey); fd.set("allowed_formats", sign.data.allowed_formats);
    fd.set("folder", sign.data.folder); fd.set("timestamp", String(sign.data.timestamp)); fd.set("signature", sign.data.signature);
    const up = await fetch(sign.data.uploadUrl, { method: "POST", body: fd }).then((res) => (res.ok ? res.json() : null)).catch(() => null) as { public_id?: string } | null;
    if (!up?.public_id) { setBusy(""); setNotice({ ok: false, text: "Upload failed. Try again." }); return; }
    const verify = await api<{ url: string }>("/api/admin/web-stories/upload", { method: "POST", body: { action: "verify", kind: "background", publicId: up.public_id, storyId: id } });
    setBusy("");
    if (verify.ok) { setSlide(i, "background", verify.data.url); setNotice({ ok: true, text: `Background ${i + 1} uploaded. Save the draft to keep it.` }); }
    else setNotice({ ok: false, text: verify.message });
  }

  if (!story || !form) return <p className="p-8 text-center text-neutral-500">{notice?.text ?? "Loading story…"}</p>;
  const ipoUrl = `https://ipoweb.in/ipo/${story.ipoSlug}`;
  const ctaOptions = [[ipoUrl, "IPO detail page"], ["https://ipoweb.in/ipo-gmp", "IPO GMP"], ["https://ipoweb.in/ipo-allotment-status", "Allotment status"], ["https://ipoweb.in/upcoming-ipo", "Upcoming IPOs"], ["https://ipoweb.in/market-news", "Market News"], ["https://ipoweb.in/", "IPOWEB home"]];
  const field = (label: string, el: React.ReactNode, extra?: React.ReactNode) => <label className="block text-sm font-bold text-neutral-800"><span className="flex justify-between gap-2"><span>{label}</span>{extra}</span>{el}</label>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/admin/web-stories" className="text-sm font-semibold text-emerald-800">← All stories</Link>
          <h1 className="mt-1 text-2xl font-black">{story.name} IPO · Web Story</h1>
          <p className="text-sm text-neutral-600">
            <span className={`rounded-full px-2 py-0.5 text-xs font-black ${story.status === "published" ? "bg-emerald-100 text-emerald-900" : "bg-neutral-100 text-neutral-700"}`}>{story.status === "published" ? "Published" : "Draft"}</span>
            {story.hasUnpublishedChanges ? <span className="ml-2 text-xs font-semibold text-amber-700">Saved changes are not yet published</span> : null}
            <span className="ml-2">IPO: <a href={`/ipo/${story.ipoSlug}`} target="_blank" rel="noopener" className="underline">/ipo/{story.ipoSlug}</a></span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={save} disabled={Boolean(busy)} className="rounded-xl border border-neutral-300 bg-[#fff] px-4 py-2 text-sm font-black disabled:opacity-50">{busy === "save" ? "Saving…" : "Save draft"}</button>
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
      {story.lastValidation && !story.lastValidation.ok ? (
        <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200"><strong>Last publish attempt failed ({new Date(story.lastValidation.at).toLocaleString("en-IN")}):</strong><ul className="mt-1 list-disc pl-5">{story.lastValidation.errors.map((e) => <li key={e}>{e}</li>)}</ul></div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <section className={`${card} grid gap-4 sm:grid-cols-2`} aria-labelledby="story-basics">
            <h2 id="story-basics" className="text-lg font-black sm:col-span-2">Story & SEO</h2>
            {field("URL slug", <input value={form.slug} disabled={Boolean(story.publishedAt)} onChange={(e) => set("slug", e.target.value)} className={input} />, story.publishedAt ? <span className="text-xs text-neutral-400">locked after publishing</span> : null)}
            {field("Category", <select value={form.category} onChange={(e) => set("category", e.target.value as Form["category"])} className={input}><option value="MAINBOARD">Mainboard</option><option value="SME">SME</option></select>)}
            <div className="sm:col-span-2">{field("Story headline (cover)", <input value={form.headline} placeholder={story.defaults[0]?.heading} onChange={(e) => set("headline", e.target.value)} className={input} />, <Count value={form.headline} max={LIMITS.headline} />)}</div>
            <div className="sm:col-span-2">{field("SEO title", <input value={form.seo_title} placeholder="Automatic from the IPO name" onChange={(e) => set("seo_title", e.target.value)} className={input} />, <Count value={form.seo_title} max={LIMITS.seoTitle} />)}</div>
            <div className="sm:col-span-2">{field("SEO description", <textarea rows={2} value={form.seo_description} placeholder="Automatic from the verified figures" onChange={(e) => set("seo_description", e.target.value)} className={input} />, <Count value={form.seo_description} max={LIMITS.seoDescription} />)}</div>
          </section>

          <section className={`${card} grid gap-4 sm:grid-cols-2`} aria-labelledby="story-facts">
            <div className="sm:col-span-2"><h2 id="story-facts" className="text-lg font-black">Verified IPO data</h2><p className="text-xs text-neutral-500">Filled from the IPO record. Leave a field blank when it is not available — the story shows “To be announced” or “—”. Never enter estimates as facts.</p></div>
            {field("Price band min (₹)", <input inputMode="decimal" value={form.bandMin} onChange={(e) => set("bandMin", e.target.value)} className={input} />)}
            {field("Price band max (₹)", <input inputMode="decimal" value={form.bandMax} onChange={(e) => set("bandMax", e.target.value)} className={input} />)}
            {field("Lot size (shares)", <input inputMode="numeric" value={form.lot} onChange={(e) => set("lot", e.target.value)} className={input} />)}
            {field("Issue size (₹ Cr)", <input inputMode="decimal" value={form.issue} onChange={(e) => set("issue", e.target.value)} className={input} />)}
            {field("Listing exchange", <input value={form.exchange} onChange={(e) => set("exchange", e.target.value)} className={input} />)}
            {field("Registrar allotment URL (https)", <input value={form.allotmentUrl} onChange={(e) => set("allotmentUrl", e.target.value)} className={input} />)}
            {field("GMP (₹, unofficial)", <input inputMode="decimal" value={form.gmp} onChange={(e) => set("gmp", e.target.value)} className={input} />)}
            {field("GMP as of (YYYY-MM-DD or date-time)", <input value={form.gmpAsOf} onChange={(e) => set("gmpAsOf", e.target.value)} className={input} />)}
            {field("Total subscription (times)", <input inputMode="decimal" value={form.sub} onChange={(e) => set("sub", e.target.value)} className={input} />)}
            {field("Subscription as of (optional)", <input value={form.subAsOf} onChange={(e) => set("subAsOf", e.target.value)} className={input} />)}
            {(["open", "close", "allotment", "refund", "listing"] as const).map((k) => <div key={k}>{field(`${k[0].toUpperCase()}${k.slice(1)} date`, <input type="date" value={form[k]} onChange={(e) => set(k, e.target.value)} className={input} />)}</div>)}
            <div className="sm:col-span-2">{field("Company overview (slide 2)", <textarea rows={4} value={form.overview} onChange={(e) => set("overview", e.target.value)} className={input} />, <Count value={form.overview} max={LIMITS.overview} />)}</div>
          </section>

          {form.slides.map((s, i) => {
            const d = story.defaults[i];
            return (
              <section key={i} className={`${card} grid gap-3 sm:grid-cols-2`} aria-labelledby={`slide-${i}`}>
                <div className="sm:col-span-2"><h2 id={`slide-${i}`} className="text-base font-black">Slide {SLIDE_TITLES[i]}</h2><p className="text-xs text-neutral-500">Empty fields use the text shown as a placeholder. Figures and dates on this slide always come from the verified data above.</p></div>
                {field("Kicker", <input value={s.kicker} placeholder={d?.kicker} onChange={(e) => setSlide(i, "kicker", e.target.value)} className={input} />, <Count value={s.kicker} max={LIMITS.kicker} />)}
                {field("Heading", <input value={s.heading} placeholder={d?.heading} onChange={(e) => setSlide(i, "heading", e.target.value)} className={input} />, <Count value={s.heading} max={LIMITS.heading} />)}
                <div className="sm:col-span-2">{field("Text", <textarea rows={3} value={s.text} placeholder={d?.text} onChange={(e) => setSlide(i, "text", e.target.value)} className={input} />, <Count value={s.text} max={LIMITS.text} />)}</div>
                {field("CTA label", <input value={s.cta_label} placeholder={d?.cta_label} onChange={(e) => setSlide(i, "cta_label", e.target.value)} className={input} />, <Count value={s.cta_label} max={LIMITS.cta} />)}
                {field("CTA opens", <select value={s.cta_href} onChange={(e) => setSlide(i, "cta_href", e.target.value)} className={input}><option value="">Default ({ctaOptions.find(([u]) => u === d?.cta_href)?.[1] ?? d?.cta_href})</option>{ctaOptions.map(([u, l]) => <option key={u} value={u}>{l}</option>)}</select>)}
                <div className="sm:col-span-2 flex flex-wrap items-center gap-3 text-sm">
                  <span className="font-bold">Background:</span>
                  <span className="text-neutral-600">{s.background ? "Uploaded image" : "Default IPOWEB background"}</span>
                  <label className="cursor-pointer rounded-lg border border-neutral-300 px-3 py-1 text-xs font-bold">{busy === `upload-${i}` ? "Uploading…" : "Upload 9:16 image"}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={Boolean(busy)} onChange={(e) => { const file = e.target.files?.[0]; if (file) upload(i, file); e.target.value = ""; }} /></label>
                  {s.background ? <button type="button" onClick={() => setSlide(i, "background", "")} className="text-xs font-bold text-rose-700">Use default</button> : null}
                </div>
              </section>
            );
          })}
          <PublishPanel<AdminStory> id={id} type="IPO_AUTO" isPublished={story.status === "published"} beforeCheck={save} onPublished={(s, message) => { setStory(s); setNotice({ ok: true, text: message }); setPreviewKey((k) => k + 1); }} />
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <div className={card}>
            <h2 className="text-base font-black">Preview (saved draft)</h2>
            <p className="text-xs text-neutral-500">Noindex preview of the last saved version. Tap the right/left side to move between slides.</p>
            <iframe key={previewKey} title="Story preview" src={`/api/admin/web-stories/${id}/preview`} className="mt-3 aspect-[9/16] w-full rounded-xl border border-neutral-200" />
          </div>
        </aside>
      </div>
    </div>
  );
}
