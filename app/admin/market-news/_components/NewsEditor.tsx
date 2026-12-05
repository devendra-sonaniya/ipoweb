"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArticleView } from "@/app/market-news/_components/ArticleView";
import { NEWS_CATEGORIES } from "@/lib/marketNews/categories";
import { NEWS_LABEL_FIELDS, parseChatGPTNews, type NewsParseResult } from "@/lib/marketNews/parser";
import { type FieldIssue, type NewsFields, type NewsStatus } from "@/lib/marketNews/schema";
import { useAdminNews } from "./AdminNewsShell";
import { ImageUploader } from "./ImageUploader";
import { applyUploadedImage, emptyFormState, fromFields, mergeExtracted, removeImage, setImageAlt, validateForm, withoutIssuesFor, type FormState } from "./newsForm";

export type EditableArticle = NewsFields & { id: string; status: NewsStatus; publishedAt: string | null; updatedAt: string };

const inputClass = "mt-1 w-full rounded-xl border border-neutral-300 bg-[#fff] px-4 py-2.5 text-[15px] text-neutral-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20";
const card = "rounded-2xl border border-neutral-200 bg-[#fff] p-5 shadow-sm sm:p-6";

function Field({ label, hint, error, children, count }: { label: string; hint?: string; error?: string; count?: [number, number]; children: ReactNode }) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-2 text-sm font-bold text-neutral-800">
        <span>{label}</span>
        {count ? <span className={`text-xs font-semibold ${count[0] > count[1] ? "text-amber-700" : "text-neutral-400"}`}>{count[0]}/{count[1]}</span> : null}
      </span>
      {children}
      {hint && !error ? <span className="mt-1 block text-xs text-neutral-500">{hint}</span> : null}
      {error ? <span className="mt-1 block text-sm font-semibold text-rose-700">{error}</span> : null}
    </label>
  );
}

export function NewsEditor({ article }: { article?: EditableArticle }) {
  const { api } = useAdminNews();
  const router = useRouter();
  const [saved, setSaved] = useState<EditableArticle | undefined>(article);
  const [state, setState] = useState<FormState>(() => (article ? fromFields(article) : emptyFormState()));
  const [baseline, setBaseline] = useState(() => JSON.stringify(state));
  const [paste, setPaste] = useState("");
  const [extractedPaste, setExtractedPaste] = useState(""); // paste text last applied with Extract Fields
  const [parseResult, setParseResult] = useState<NewsParseResult | null>(null);
  const [serverIssues, setServerIssues] = useState<FieldIssue[]>([]);
  const [showErrors, setShowErrors] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);
  const [uploading, setUploading] = useState(false);
  const submitting = useRef(false); // blocks a second click before React re-renders the disabled button

  // Functional updates: every change applies to the latest state (no stale closures).
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => { setState((s) => ({ ...s, [key]: value })); setServerIssues((list) => withoutIssuesFor(list, key)); };
  const updateImage = (fn: (s: FormState) => FormState) => { setState(fn); setServerIssues((list) => withoutIssuesFor(list, "image")); };
  const dirty = JSON.stringify(state) !== baseline;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // One snapshot of the current state drives field errors, the checklist, the preview and the payload.
  const publishCheck = validateForm(state, "publish");
  const { input, schemaIssues } = publishCheck;
  const parsed = { fields: publishCheck.fields };
  const publishIssues = publishCheck.requirementIssues;
  const allIssues = [...schemaIssues, ...(showErrors ? publishIssues : []), ...serverIssues];
  const errorFor = (field: string) => allIssues.find((i) => i.field === field || i.field.startsWith(`${field}.`))?.message;

  function extract() {
    const result = parseChatGPTNews(paste);
    setParseResult(result);
    const found = result.found.map((label) => NEWS_LABEL_FIELDS[label]).filter(Boolean);
    setState((s) => mergeExtracted(s, result.fields, found));
    setExtractedPaste(paste);
    if (!found.length) {
      setShowErrors(true);
      setNotice({ kind: "error", text: "No fields were recognised in the pasted text, so the form was not changed. Use labels such as HEADLINE:, CATEGORY:, SUMMARY:, ARTICLE:, SOURCE NAME:, SOURCE URL:, IMAGE ALT:." });
      return;
    }
    setShowErrors(true);
    setNotice({ kind: result.errors.length ? "error" : "ok", text: result.errors.length ? `Extracted ${result.found.length} fields with ${result.errors.length} problem(s). Review below.` : `Extracted ${result.found.length} fields. Review every field, upload an image, then save.` });
  }

  async function save(intent: "draft" | "publish") {
    if (submitting.current) return;
    setShowErrors(true);
    setNotice(null);
    if (uploading) { setNotice({ kind: "error", text: "Wait for the featured image upload to finish." }); return; }
    const check = validateForm(state, intent); // the state of this render = the latest committed input
    if (!check.fields || check.blocking.length) {
      const notExtracted = paste.trim() && paste !== extractedPaste
        ? " Your pasted news has not been applied to the form yet — click “Extract Fields” first, then review and publish."
        : "";
      setNotice({ kind: "error", text: `${intent === "publish" ? "Cannot publish" : "Cannot save"}: fix ${check.blocking.length} highlighted field(s).${notExtracted}` });
      return;
    }
    submitting.current = true;
    setSaving(true);
    const result = await api<{ message: string; article: EditableArticle }>(saved ? `/api/admin/market-news/${saved.id}` : "/api/admin/market-news", {
      method: saved ? "PUT" : "POST", body: { intent, fields: check.input },
    }).finally(() => { submitting.current = false; });
    setSaving(false);
    if (!result.ok) { setServerIssues(result.issues); setNotice({ kind: "error", text: result.message }); return; }
    const next = fromFields(result.data.article);
    setState(next);
    setBaseline(JSON.stringify(next));
    setSaved(result.data.article);
    setNotice({ kind: "ok", text: result.data.message });
    if (!saved) router.replace(`/admin/market-news/edit/${result.data.article.id}`);
  }

  const status = saved?.status;
  const previewData = {
    ...(parsed.fields ?? input as unknown as NewsFields),
    featuredImage: state.image,
    publishedAt: saved?.publishedAt ?? null,
    updatedAt: saved?.updatedAt ?? null,
  };

  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => setPreview((p) => !p)} className="rounded-full border border-neutral-300 bg-[#fff] px-4 py-2 text-sm font-bold text-neutral-800 hover:bg-neutral-100">{preview ? "← Back to editor" : "Preview"}</button>
      <button type="button" disabled={saving || uploading} onClick={() => save("draft")} className="rounded-full border border-emerald-800 bg-[#fff] px-4 py-2 text-sm font-bold text-emerald-900 hover:bg-emerald-50 disabled:opacity-50">{status === "published" ? "Unpublish & Save Draft" : "Save Draft"}</button>
      <button type="button" disabled={saving || uploading} onClick={() => save("publish")} className="rounded-full bg-emerald-800 px-5 py-2 text-sm font-bold text-[#fff] hover:bg-emerald-900 disabled:opacity-50">{saving ? "Saving…" : uploading ? "Uploading image…" : status === "published" ? "Update Published Article" : "Publish"}</button>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/market-news" className="text-sm font-semibold text-emerald-800 hover:underline">← All news</Link>
          <h1 className="mt-1 text-2xl font-black sm:text-3xl">{saved ? "Edit News" : "Create News"}</h1>
          <p className="mt-1 text-sm text-neutral-600">
            Status: <strong className="uppercase">{status ?? "new"}</strong>{dirty ? <span className="ml-2 text-amber-700">· unsaved changes</span> : null}
            {status === "published" && saved ? <> · <Link href={`/market-news/${saved.slug}`} target="_blank" className="font-semibold text-emerald-800 hover:underline">View live ↗</Link></> : null}
          </p>
        </div>
        {actions}
      </div>
      {notice ? <p role="status" className={`rounded-xl px-4 py-3 text-sm font-semibold ${notice.kind === "ok" ? "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200" : "bg-rose-50 text-rose-800 ring-1 ring-rose-200"}`}>{notice.text}</p> : null}

      {preview ? (
        <div className={`${card} py-8`}>
          <p className="mb-6 rounded-lg bg-amber-50 px-3 py-2 text-center text-xs font-bold uppercase tracking-wide text-amber-800">Preview — not published</p>
          <ArticleView article={previewData} breadcrumb={false} />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-6">
            <section className={card} aria-labelledby="paste-heading">
              <h2 id="paste-heading" className="text-lg font-black text-emerald-900">PASTE CHATGPT NEWS</h2>
              <p className="mt-1 text-sm text-neutral-600">Paste the complete <code className="rounded bg-neutral-100 px-1">[IPOWEB NEWS] … [/IPOWEB NEWS]</code> package. Fields are extracted locally (no AI service) and never published automatically.</p>
              <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={12} spellCheck={false} placeholder={"[IPOWEB NEWS]\n\nHEADLINE:\n…\n\nCATEGORY:\nIPO News\n\n…\n\n[/IPOWEB NEWS]"} className={`${inputClass} font-mono text-sm`} />
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={!paste.trim()} onClick={extract} className="rounded-full bg-emerald-800 px-5 py-2 text-sm font-bold text-[#fff] hover:bg-emerald-900 disabled:opacity-50">Extract Fields</button>
                <button type="button" onClick={() => { setPaste(""); setParseResult(null); }} className="rounded-full border border-neutral-300 px-4 py-2 text-sm font-bold text-neutral-700 hover:bg-neutral-100">Clear</button>
              </div>
              {parseResult ? (
                <div className="mt-4 space-y-2 text-sm">
                  {parseResult.errors.map((e, i) => <p key={`e${i}`} className="rounded-lg bg-rose-50 px-3 py-2 font-semibold text-rose-800">✕ {e.message}</p>)}
                  {parseResult.warnings.map((w, i) => <p key={`w${i}`} className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">! {w}</p>)}
                  {!parseResult.errors.length ? <p className="rounded-lg bg-emerald-50 px-3 py-2 font-semibold text-emerald-900">✓ All required sections found.</p> : null}
                </div>
              ) : null}
            </section>

            <section className={`${card} space-y-5`} aria-label="Article fields">
              <Field label="Headline *" error={errorFor("title")} count={[state.title.length, 200]}>
                <input value={state.title} onChange={(e) => set("title", e.target.value)} className={inputClass} />
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Category *" error={errorFor("category")}>
                  <select value={state.category} onChange={(e) => set("category", e.target.value)} className={inputClass}>
                    <option value="">Select category</option>
                    {NEWS_CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                  </select>
                </Field>
                <Field label="URL slug" hint="Optional. Generated from the headline when empty." error={errorFor("slug")}>
                  <input value={state.slug} onChange={(e) => set("slug", e.target.value.toLowerCase())} placeholder="auto" className={inputClass} />
                </Field>
              </div>
              <Field label="Summary *" error={errorFor("summary")} count={[state.summary.length, 600]}>
                <textarea rows={3} value={state.summary} onChange={(e) => set("summary", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Article *" hint="Plain text. Blank line = new paragraph. Supports ## headings, - bullets, **bold** and [text](https://link)." error={errorFor("content")} count={[state.content.length, 50_000]}>
                <textarea rows={18} value={state.content} onChange={(e) => set("content", e.target.value)} className={`${inputClass} leading-7`} />
              </Field>
              <Field label="Key highlights" hint="One highlight per line." error={errorFor("highlights")}>
                <textarea rows={4} value={state.highlightsText} onChange={(e) => set("highlightsText", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Tags" hint="Comma separated, max 15." error={errorFor("tags")}>
                <input value={state.tagsText} onChange={(e) => set("tagsText", e.target.value)} className={inputClass} />
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Source name" hint="Official source. Required except for IPOWEB Analysis." error={errorFor("sourceName")}>
                  <input value={state.sourceName} onChange={(e) => set("sourceName", e.target.value)} className={inputClass} />
                </Field>
                <Field label="Source URL" error={errorFor("sourceUrl")}>
                  <input type="url" value={state.sourceUrl} onChange={(e) => set("sourceUrl", e.target.value)} placeholder="https://" className={inputClass} />
                </Field>
              </div>
              <Field label="Related IPO / stock links" hint='One per line: "Label | /ipo/slug" or "Label | https://…"' error={errorFor("relatedLinks")}>
                <textarea rows={3} value={state.relatedText} onChange={(e) => set("relatedText", e.target.value)} className={inputClass} />
              </Field>
              <Field label="Author" error={errorFor("author")}>
                <input value={state.author} onChange={(e) => set("author", e.target.value)} className={inputClass} />
              </Field>
            </section>

            <section className={`${card} space-y-5`} aria-label="SEO">
              <h2 className="text-lg font-black">SEO</h2>
              <Field label="SEO title" hint="Defaults to the headline. Aim for ≤ 60 characters." error={errorFor("seoTitle")} count={[state.seoTitle.length, 60]}>
                <input value={state.seoTitle} onChange={(e) => set("seoTitle", e.target.value)} className={inputClass} />
              </Field>
              <Field label="SEO description" hint="Defaults to the summary. Aim for ≤ 160 characters." error={errorFor("seoDescription")} count={[state.seoDescription.length, 160]}>
                <textarea rows={2} value={state.seoDescription} onChange={(e) => set("seoDescription", e.target.value)} className={inputClass} />
              </Field>
            </section>
          </div>

          <aside className="space-y-6 lg:sticky lg:top-6 lg:self-start">
            <section className={card} aria-labelledby="image-heading">
              <h2 id="image-heading" className="mb-3 text-lg font-black">Featured Image *</h2>
              <ImageUploader value={state.image} onUploaded={(img) => updateImage((s) => applyUploadedImage(s, img))} onRemove={() => updateImage(removeImage)} onBusyChange={setUploading} error={errorFor("featuredImage.url")} />
              <div className="mt-4">
                <Field label="Image alt text *" error={errorFor("featuredImage.alt")} count={[state.image.alt.length, 200]}>
                  <input value={state.image.alt} onChange={(e) => { const alt = e.target.value; updateImage((s) => setImageAlt(s, alt)); }} className={inputClass} />
                </Field>
              </div>
            </section>
            <section className={`${card} space-y-3`} aria-label="Visibility">
              <label className="flex items-center justify-between gap-3 text-sm font-bold">Featured News<input type="checkbox" checked={state.isFeatured} onChange={(e) => set("isFeatured", e.target.checked)} className="size-5 accent-emerald-700" /></label>
              <label className="flex items-center justify-between gap-3 text-sm font-bold">Breaking News<input type="checkbox" checked={state.isBreaking} onChange={(e) => set("isBreaking", e.target.checked)} className="size-5 accent-emerald-700" /></label>
            </section>
            <section className={card} aria-label="Publish checklist">
              <h2 className="text-lg font-black">Publish checklist</h2>
              {publishIssues.length || schemaIssues.length ? (
                <ul className="mt-3 space-y-1.5 text-sm text-rose-800">{[...schemaIssues, ...publishIssues].map((i, n) => <li key={n}>✕ {i.message}</li>)}</ul>
              ) : <p className="mt-3 text-sm font-semibold text-emerald-800">✓ Ready to publish.</p>}
              <div className="mt-4">{actions}</div>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
