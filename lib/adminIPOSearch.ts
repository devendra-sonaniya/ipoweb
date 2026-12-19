/**
 * Admin IPO search by name (runs on the IPO list the admin page already loads from /api/ipos).
 *
 * - Case-insensitive; extra spaces are ignored.
 * - Names that START with the query are always matched ("S", "Sup" → names starting with S / Sup).
 * - For queries of 3+ characters, a name containing a WORD that starts with the query also matches
 *   ("Krishna" → "Shree Krishna Ltd"). Short queries stay strict so "S" lists only names starting with S.
 * - Name-start matches come first, then word matches; each group alphabetical. Empty query → no results.
 */
const clean = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();

export function searchIPOsByName<T extends { name: string }>(records: readonly T[], query: string): T[] {
  const q = clean(query);
  if (!q) return [];
  const starts: T[] = [];
  const words: T[] = [];
  for (const record of records) {
    const name = clean(record.name ?? "");
    if (!name) continue;
    if (name.startsWith(q)) starts.push(record);
    else if (q.length >= 3 && name.split(/[\s().,&/-]+/).some((_, i, parts) => parts.slice(i).join(" ").startsWith(q))) words.push(record);
  }
  const byName = (a: T, b: T) => a.name.localeCompare(b.name);
  return [...starts.sort(byName), ...words.sort(byName)];
}

/** "MAINBOARD" → "Mainboard", any SME variant → "SME", otherwise the recorded type (or "--"). */
export function ipoTypeLabel(type?: string | null) {
  const t = (type ?? "").trim().toUpperCase();
  if (t === "MAINBOARD") return "Mainboard";
  if (/\bSME\b/.test(t)) return "SME";
  return t || "--";
}
