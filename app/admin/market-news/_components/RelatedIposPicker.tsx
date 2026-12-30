"use client";

import { useEffect, useMemo, useState } from "react";
import { useAdminNews } from "./AdminNewsShell";

type IpoOption = { id: string; name: string; type: string };
export const MAX_RELATED_IPOS = 10;
const typeLabel = (type: string) => (/\bSME\b/i.test(type) ? "SME" : /mainboard/i.test(type) ? "Mainboard" : type || "IPO");

/** IPO options from the existing IPO list API (id, name, type only); records without an id are skipped. */
export function toIpoOptions(records: unknown): IpoOption[] {
  if (!Array.isArray(records)) return [];
  return records
    .filter((r): r is { id: string; name: string; type?: string } => Boolean(r) && typeof r.id === "string" && /^[a-f0-9]{24}$/.test(r.id) && typeof r.name === "string" && Boolean(r.name.trim()))
    .map((r) => ({ id: r.id, name: r.name.trim(), type: typeof r.type === "string" ? r.type : "" }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Matches by name, case-insensitive; already selected IPOs are not offered again. */
export function filterIpoOptions(options: readonly IpoOption[], query: string, selected: readonly string[], limit = 8): IpoOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return options.filter((o) => !selected.includes(o.id) && o.name.toLowerCase().includes(q)).slice(0, limit);
}

/** Optional "Related IPOs" multi-select for the News editor. Stores IPO record ids. */
export function RelatedIposPicker({ value, onChange, inputClass }: { value: string[]; onChange: (ids: string[]) => void; inputClass: string }) {
  const { api } = useAdminNews();
  const [options, setOptions] = useState<IpoOption[]>([]);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let active = true;
    api<unknown>("/api/ipos").then((result) => {
      if (!active) return;
      if (result.ok) setOptions(toIpoOptions(result.data)); else setLoadError(result.message);
    });
    return () => { active = false; };
  }, [api]);

  const byId = useMemo(() => new Map(options.map((o) => [o.id, o])), [options]);
  const matches = filterIpoOptions(options, query, value);
  const full = value.length >= MAX_RELATED_IPOS;

  return (
    <div className="space-y-2">
      {value.length ? (
        <ul className="flex flex-wrap gap-2" aria-label="Selected related IPOs">
          {value.map((id) => {
            const ipo = byId.get(id);
            return (
              <li key={id} className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 py-1 pl-3 pr-1 text-sm font-semibold text-emerald-900">
                {ipo ? <>{ipo.name} <span className="text-xs font-medium text-neutral-500">{typeLabel(ipo.type)}</span></> : <span className="text-neutral-500">{options.length ? "IPO not found (removed)" : "Loading…"}</span>}
                <button type="button" onClick={() => onChange(value.filter((v) => v !== id))} aria-label={`Remove ${ipo?.name ?? "IPO"}`} className="rounded-full px-1.5 text-neutral-500 hover:bg-emerald-100 hover:text-neutral-900">×</button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        disabled={full || Boolean(loadError)}
        placeholder={full ? `Maximum ${MAX_RELATED_IPOS} IPOs selected` : "Search IPO by name…"}
        aria-label="Search IPOs to link"
        className={inputClass}
      />
      {loadError ? <p className="text-sm font-semibold text-rose-700">Could not load IPOs: {loadError}</p> : null}
      {matches.length ? (
        <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-[#fff]" aria-label="Matching IPOs">
          {matches.map((o) => (
            <li key={o.id}>
              <button type="button" onClick={() => { onChange([...value, o.id]); setQuery(""); }} className="flex w-full items-baseline justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-emerald-50">
                <span className="font-semibold text-neutral-900">{o.name}</span><span className="text-xs text-neutral-500">{typeLabel(o.type)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : query.trim() && options.length ? <p className="text-sm text-neutral-500">No IPO matches “{query.trim()}”.</p> : null}
    </div>
  );
}
