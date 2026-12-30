"use client";

import { useState } from "react";
import type { QualityReport } from "@/lib/webStoryStore/quality";
import type { StoryType } from "@/lib/webStoryStore/storyTypes";
import { useStoriesApi } from "./StoriesShell";

/**
 * Quality gate + editorial approval before Publish (the server enforces the same rules again).
 * Errors block. Every warning needs a tick. The editor confirms the review (News: also the source check).
 */
export function PublishPanel<S>({ id, type, isPublished, beforeCheck, onPublished }: { id: string; type: StoryType; isPublished: boolean; beforeCheck: () => Promise<boolean>; onPublished: (story: S, message: string) => void }) {
  const api = useStoriesApi();
  const [report, setReport] = useState<QualityReport | null>(null);
  const [ack, setAck] = useState<Set<string>>(new Set());
  const [editorial, setEditorial] = useState(false);
  const [source, setSource] = useState(false);
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState<{ text: string; issues: string[] } | null>(null);

  async function check() {
    setProblem(null);
    if (!(await beforeCheck())) return;
    setBusy("check");
    const r = await api<{ report: QualityReport }>(`/api/admin/web-stories/${id}/actions`, { method: "POST", body: { action: "check" } });
    setBusy("");
    if (!r.ok) { setProblem({ text: r.message, issues: r.issues }); return; }
    setReport(r.data.report); setAck(new Set()); setEditorial(false); setSource(false);
  }

  async function publish() {
    if (!report) return;
    setBusy("publish"); setProblem(null);
    const r = await api<{ story: S; message: string; warnings?: string[] }>(`/api/admin/web-stories/${id}/actions`, { method: "POST", body: { action: "publish", approval: { editorial, sourceVerified: source, acknowledgedWarnings: [...ack] } } });
    setBusy("");
    if (!r.ok) { setProblem({ text: r.message, issues: r.issues }); return; }
    setReport(null);
    onPublished(r.data.story, r.data.message + (r.data.warnings?.length ? ` AMP validator notes: ${r.data.warnings.join("; ")}` : ""));
  }

  const ready = report && report.ok && report.warnings.every((w) => ack.has(w.code)) && editorial && (type !== "NEWS" || source);
  return (
    <section aria-labelledby={`publish-${id}`} className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5">
      <h2 id={`publish-${id}`} className="text-lg font-black">{isPublished ? "Publish changes" : "Review & publish"}</h2>
      <p className="mt-1 text-xs text-neutral-600">Saves the draft, then runs the editorial quality checks. Publishing also runs the technical checks (text fit, fonts, official AMP validator). Nothing is published automatically.</p>
      <button type="button" onClick={check} disabled={Boolean(busy)} className="mt-3 rounded-xl border border-emerald-700 bg-[#fff] px-4 py-2 text-sm font-black text-emerald-800 disabled:opacity-50">{busy === "check" ? "Saving & checking…" : report ? "Save & re-check" : "Save & run quality check"}</button>

      {problem ? <div role="alert" className="mt-3 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 ring-1 ring-rose-200">{problem.text}{problem.issues.length ? <ul className="mt-1 list-disc pl-5 font-normal">{problem.issues.map((i) => <li key={i}>{i}</li>)}</ul> : null}</div> : null}

      {report ? (
        <div className="mt-4 space-y-4 text-sm">
          {report.errors.length ? (
            <div className="rounded-xl bg-rose-50 p-4 ring-1 ring-rose-200">
              <p className="font-black text-rose-800">Errors: {report.errors.length} (publishing is blocked until fixed)</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-rose-900">{report.errors.map((e) => <li key={e.code}>{e.message}</li>)}</ul>
            </div>
          ) : <p className="rounded-xl bg-emerald-50 p-3 font-bold text-emerald-900 ring-1 ring-emerald-200">No blocking errors.</p>}
          {report.warnings.length ? (
            <fieldset className="rounded-xl bg-amber-50 p-4 ring-1 ring-amber-200">
              <legend className="px-1 font-black text-amber-900">Warnings: {report.warnings.length} (tick each one you have reviewed)</legend>
              <ul className="mt-1 space-y-2">{report.warnings.map((w) => (
                <li key={w.code}><label className="flex items-start gap-2 text-amber-950"><input type="checkbox" className="mt-1" checked={ack.has(w.code)} disabled={!report.ok} onChange={(e) => setAck((s) => { const n = new Set(s); if (e.target.checked) n.add(w.code); else n.delete(w.code); return n; })} /><span>{w.message}</span></label></li>
              ))}</ul>
            </fieldset>
          ) : null}
          {report.ok ? (
            <div className="space-y-2 rounded-xl bg-[#fff] p-4 ring-1 ring-neutral-200">
              <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={editorial} onChange={(e) => setEditorial(e.target.checked)} /><span><strong>Editorial approval:</strong> I reviewed the complete story in the preview. It is accurate, not misleading, and contains no invented facts, figures, dates or quotes.</span></label>
              {type === "NEWS" ? <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={source} onChange={(e) => setSource(e.target.checked)} /><span><strong>Source verified:</strong> every fact, figure, date and quote was checked against the cited source.</span></label> : null}
            </div>
          ) : null}
          <p className="text-xs text-neutral-500">{report.note}</p>
          <button type="button" onClick={publish} disabled={!ready || Boolean(busy)} className="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-black text-[#fff] disabled:opacity-40">{busy === "publish" ? "Running checks & publishing…" : isPublished ? "Publish changes" : "Publish"}</button>
        </div>
      ) : null}
    </section>
  );
}
