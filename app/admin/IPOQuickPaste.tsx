"use client";

import { useState } from "react";
import { parseIPOQuickPaste, QUICK_PASTE_FIELD_HINTS, QUICK_PASTE_TEMPLATE, type QuickPasteField, type QuickPasteResult } from "@/lib/ipoQuickPaste";

/**
 * IPOForm fields that are saved but have no input in the admin form below. Values extracted
 * for them are editable here instead, so every extracted field can be reviewed before saving.
 */
export const FIELDS_WITHOUT_FORM_INPUT: readonly QuickPasteField[] = [
  "shareholderSubscription", "employeeDiscount", "retailDiscount", "financials", "peerMarketCap", "peerROE", "peerDebtEquity", "peer1MarketCap",
];

const inputClass = "mt-2 w-full rounded-xl border border-slate-600 bg-slate-950 px-4 py-3 outline-none focus:border-green-500";
const secondary = "rounded-xl border border-slate-600 px-4 py-2 text-sm font-bold text-slate-200 hover:border-green-400 disabled:opacity-50";

type Conflict = { field: QuickPasteField; current: string; next: string };

/**
 * Splits extracted values into those safe to fill and those that would replace a value the admin
 * already has. In edit mode every non-empty value counts as existing; for a new IPO, untouched
 * form defaults (e.g. type MAINBOARD) may be replaced.
 */
export function planQuickPasteApply(values: QuickPasteResult["values"], form: Record<string, unknown>, defaults: Record<string, unknown>, editing: boolean) {
  const fill: Partial<Record<QuickPasteField, string>> = {};
  const conflicts: Conflict[] = [];
  for (const [field, next] of Object.entries(values) as [QuickPasteField, string][]) {
    const current = currentValue(form, field);
    const untouchedDefault = !editing && current === (defaults[field] ?? "");
    if (!current.trim() || untouchedDefault || current === next) fill[field] = next;
    else conflicts.push({ field, current, next });
  }
  return { fill, conflicts };
}

const currentValue = (form: Record<string, unknown>, field: string) => (typeof form[field] === "string" ? (form[field] as string) : "");
const short = (v: string, n = 120) => (v.length > n ? `${v.slice(0, n)}…` : v);

export default function IPOQuickPaste({ form, defaults, editing, onApply, labelFor }: {
  form: Record<string, unknown>;
  defaults: Record<string, unknown>;
  editing: boolean;
  onApply: (patch: Partial<Record<QuickPasteField, string>>) => void;
  labelFor: (field: string) => string;
}) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<QuickPasteResult | null>(null);
  const [selected, setSelected] = useState<Partial<Record<QuickPasteField, boolean>>>({});
  const [conflicting, setConflicting] = useState<Set<QuickPasteField>>(new Set());
  const [choice, setChoice] = useState<Partial<Record<QuickPasteField, string>>>({});
  const [appliedFields, setAppliedFields] = useState<QuickPasteField[]>([]);
  const [notice, setNotice] = useState("");

  function extract() {
    const parsed = parseIPOQuickPaste(text);
    const plan = planQuickPasteApply(parsed.values, form, defaults, editing);
    setResult(parsed);
    // Preview first: new values are pre-selected; values that would replace existing data are not.
    setSelected(Object.fromEntries(parsed.found.map((f) => [f, f in plan.fill])));
    setConflicting(new Set(plan.conflicts.map((c) => c.field)));
    setChoice({});
    setAppliedFields([]);
    setNotice(parsed.found.length || parsed.duplicates.length ? "" : "No IPO fields were recognised. Check the unsupported list below or use Insert template.");
  }

  function apply() {
    if (!result) return;
    const patch: Partial<Record<QuickPasteField, string>> = {};
    for (const f of result.found) if (selected[f]) patch[f] = result.values[f]!;
    for (const d of result.duplicates) if (choice[d.field]) patch[d.field] = choice[d.field]!;
    onApply(patch);
    const fields = Object.keys(patch) as QuickPasteField[];
    setAppliedFields(fields);
    setNotice(`${fields.length} field${fields.length === 1 ? "" : "s"} applied to the form. Review them below, then save the IPO as usual.`);
  }

  const reset = () => { setText(""); setResult(null); setSelected({}); setChoice({}); setAppliedFields([]); setNotice(""); };
  const selectedCount = result ? result.found.filter((f) => selected[f]).length + result.duplicates.filter((d) => choice[d.field]).length : 0;
  const extraFields = FIELDS_WITHOUT_FORM_INPUT.filter((f) => appliedFields.includes(f));

  return (
    <section aria-labelledby="quick-paste-heading" className="rounded-2xl border border-green-500/30 bg-slate-950/60 p-5 md:col-span-2">
      <h2 id="quick-paste-heading" className="text-2xl font-black text-green-400">Quick Paste &amp; Auto Extract</h2>
      <p className="mt-1 text-sm text-slate-400">
        Paste IPO data in the IPOWEB format or a detailed IPO document. Fields are extracted locally (no AI) into a preview; nothing changes in the form until you apply. GMP is not imported. Market Cap (Post IPO) is in ₹ Crore.
      </p>
      <label className="mt-3 block text-sm font-bold">
        IPO data
        <textarea rows={12} value={text} onChange={(e) => setText(e.target.value)} placeholder={"[IPOWEB IPO]\nIPO Name: …\nPrice Band: …\n[/IPOWEB IPO]"} className={`${inputClass} min-h-64 resize-y font-mono text-sm`} />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={extract} disabled={!text.trim()} className="rounded-xl bg-green-500 px-5 py-3 font-black text-slate-950 disabled:opacity-50">Extract &amp; Auto Fill</button>
        <button type="button" className={secondary} disabled={Boolean(text.trim())} onClick={() => setText(QUICK_PASTE_TEMPLATE)}>Insert template</button>
        <button type="button" className={secondary} disabled={!text && !result} onClick={reset}>Clear</button>
      </div>

      {notice && <p role="status" className="mt-3 text-sm font-bold text-green-300">{notice}</p>}

      {result && (
        <div className="mt-4 space-y-3 text-sm" aria-live="polite">
          <ul aria-label="Extraction summary" className="flex flex-wrap gap-2 text-xs font-bold">
            <li className="rounded-full bg-green-500/15 px-3 py-1 text-green-300">Ready to import: {result.found.length}</li>
            <li className="rounded-full bg-yellow-500/15 px-3 py-1 text-yellow-200">Duplicates: {result.duplicates.length}</li>
            <li className="rounded-full bg-slate-700 px-3 py-1 text-slate-200">Unsupported: {result.unsupported.length}</li>
            <li className="rounded-full bg-red-500/15 px-3 py-1 text-red-300">Validation errors: {result.errors.length}</li>
            <li className="rounded-full bg-slate-800 px-3 py-1 text-slate-300">Missing: {result.missing.length}</li>
            {result.notes.length > 0 && <li className="rounded-full bg-slate-800 px-3 py-1 text-slate-300">Notes: {result.notes.length}</li>}
            {conflicting.size > 0 && <li className="rounded-full bg-yellow-500/15 px-3 py-1 text-yellow-200">Would replace existing: {conflicting.size}</li>}
          </ul>
          {result.info.map((m) => <p key={m} className="text-slate-400">ℹ {m}</p>)}

          {result.notes.length > 0 && (
            <details className="rounded-xl border border-slate-700 p-4">
              <summary className="cursor-pointer font-bold text-slate-200">Notes from the source ({result.notes.length}) — information only, not imported</summary>
              <ul className="mt-2 space-y-2">
                {result.notes.map((n) => <li key={n.line} className="whitespace-pre-wrap break-words text-slate-300"><span className="text-slate-500">Line {n.line}</span> · {n.text}</li>)}
              </ul>
            </details>
          )}

          {result.found.length > 0 && (
            <details open className="rounded-xl border border-slate-700 p-4">
              <summary className="cursor-pointer font-bold">Preview ({result.found.length}) — ticked values will be applied</summary>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className={secondary} onClick={() => setSelected(Object.fromEntries(result.found.map((f) => [f, !conflicting.has(f)])))}>Select new values only</button>
                <button type="button" className={secondary} onClick={() => setSelected({})}>Select none</button>
              </div>
              <div className="mt-3 max-h-[28rem] overflow-auto">
                <table className="w-full min-w-[640px] border-collapse text-left">
                  <thead><tr className="text-xs uppercase text-slate-400"><th className="p-2">Apply</th><th className="p-2">Field</th><th className="p-2">Extracted (line)</th><th className="p-2">Current form value</th></tr></thead>
                  <tbody>
                    {result.found.map((f) => {
                      const current = currentValue(form, f);
                      const conflict = conflicting.has(f);
                      return (
                        <tr key={f} className="border-t border-slate-800 align-top">
                          <td className="p-2"><input type="checkbox" aria-label={`Apply ${labelFor(f)}`} checked={Boolean(selected[f])} onChange={(e) => setSelected((s) => ({ ...s, [f]: e.target.checked }))} /></td>
                          <td className="p-2 font-bold">{labelFor(f)}{QUICK_PASTE_FIELD_HINTS[f] && <span className="block text-xs font-normal text-slate-400">Expects {QUICK_PASTE_FIELD_HINTS[f]}</span>}{conflict && <span className="ml-2 rounded bg-yellow-500/20 px-1.5 text-[10px] text-yellow-200">REPLACES EXISTING</span>}</td>
                          <td className="whitespace-pre-wrap break-words p-2">{short(result.values[f]!)} <span className="text-xs text-slate-500">(line {result.sources[f]})</span></td>
                          <td className="whitespace-pre-wrap break-words p-2 text-slate-400">{current ? short(current) : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </details>
          )}

          {result.duplicates.length > 0 && (
            <div className="rounded-xl border border-yellow-400/40 bg-yellow-500/5 p-4">
              <p className="font-bold text-yellow-200">Duplicate fields with different values — choose one (nothing is picked automatically):</p>
              {result.duplicates.map((d) => (
                <fieldset key={d.field} className="mt-3">
                  <legend className="font-bold">{labelFor(d.field)}{currentValue(form, d.field) && <span className="ml-2 text-xs font-normal text-slate-400">current: {short(currentValue(form, d.field), 60)}</span>}</legend>
                  {d.options.map((o) => (
                    <label key={`${o.line}-${o.value}`} className="mt-1 flex items-start gap-2">
                      <input type="radio" name={`dup-${d.field}`} checked={choice[d.field] === o.value} onChange={() => setChoice((c) => ({ ...c, [d.field]: o.value }))} />
                      <span className="break-words">Line {o.line}: {short(o.value)}{o.note ? <span className="text-slate-400"> ({o.note})</span> : null}</span>
                    </label>
                  ))}
                  <label className="mt-1 flex items-center gap-2 text-slate-400"><input type="radio" name={`dup-${d.field}`} checked={!choice[d.field]} onChange={() => setChoice((c) => ({ ...c, [d.field]: undefined }))} /> Skip this field</label>
                </fieldset>
              ))}
            </div>
          )}

          {(result.found.length > 0 || result.duplicates.length > 0) && (
            <button type="button" onClick={apply} disabled={selectedCount === 0} className="rounded-xl bg-green-500 px-5 py-3 font-black text-slate-950 disabled:opacity-50">
              Apply {selectedCount} selected field{selectedCount === 1 ? "" : "s"} to form
            </button>
          )}

          {result.errors.length > 0 && (
            <details open className="rounded-xl border border-red-500/40 p-4">
              <summary className="cursor-pointer font-bold text-red-300">Validation errors ({result.errors.length}) — not imported</summary>
              <ul className="mt-2 list-inside list-disc text-red-300">{result.errors.map((e, i) => <li key={i}>{e.line ? `Line ${e.line}: ` : ""}{e.message}</li>)}</ul>
            </details>
          )}

          {result.unsupported.length > 0 && (
            <details className="rounded-xl border border-slate-700 p-4">
              <summary className="cursor-pointer font-bold">Unsupported fields ({result.unsupported.length}) — no matching IPO form field, not imported</summary>
              <ul className="mt-2 space-y-1">
                {result.unsupported.map((u, i) => <li key={i} className="break-words"><span className="text-slate-500">Line {u.line}</span> · <span className="font-bold">{u.label}</span>{u.value ? `: ${short(u.value, 160)}` : ""} <span className="text-xs text-slate-400">— {u.reason}</span></li>)}
              </ul>
            </details>
          )}

          {result.warnings.length > 0 && (
            <details className="rounded-xl border border-slate-700 p-4">
              <summary className="cursor-pointer font-bold text-yellow-200">Warnings ({result.warnings.length})</summary>
              <ul className="mt-2 list-inside list-disc text-yellow-100/80">{result.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
            </details>
          )}

          <details className="rounded-xl border border-slate-700 p-4">
            <summary className="cursor-pointer font-bold">Missing fields ({result.missing.length})</summary>
            <p className="mt-2 text-slate-400">{result.missing.map(labelFor).join(", ") || "None"}</p>
          </details>

          {extraFields.length > 0 && (
            <div className="rounded-xl border border-slate-700 p-4">
              <p className="font-bold">Applied fields that have no input in the form below (saved with the IPO):</p>
              <div className="mt-2 grid gap-3 md:grid-cols-2">
                {extraFields.map((f) => (
                  <label key={f} className="font-bold">{labelFor(f)}
                    {f === "financials"
                      ? <textarea rows={3} value={currentValue(form, f)} onChange={(e) => onApply({ [f]: e.target.value })} className={inputClass} />
                      : <input value={currentValue(form, f)} onChange={(e) => onApply({ [f]: e.target.value })} className={inputClass} />}
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
