import Link from "next/link";
import type { ClosingRow } from "@/lib/closingToday";
import { formatMultiple } from "@/lib/subscriptionView";

const metric = (n: number | null) => formatMultiple(n) ?? "—";
/** Same IPO-name colours as the homepage IPO table: Mainboard sky, SME yellow, otherwise neutral. */
const NAME_TONE: Record<ClosingRow["category"], string> = { MAINBOARD: "text-sky-400", SME: "text-yellow-400", OTHER: "text-slate-100" };
const COLUMNS = [
  ["QIB", "qib", "text-blue-400"],
  ["NII", "nii", "text-purple-400"],
  ["RETAIL", "retail", "text-pink-400"],
  ["TOTAL", "total", "text-green-500"],
] as const;

/**
 * IPOs whose bidding closes today (IST) in one compact bordered table: IPO name (category colour) with
 * price band · issue size, then QIB / NII / RETAIL / TOTAL exactly as recorded ("—" when missing).
 * The box has the same width and position as the homepage IPO table. Columns sit right after the name
 * (fixed widths); all five stay visible on a 375px phone. No GMP, badges or update times.
 * Hidden when no IPO closes today.
 */
export function ClosingTodayIPOs({ rows }: { rows: ClosingRow[] }) {
  if (!rows.length) return null;
  return (
    <section aria-labelledby="closing-today" className="bg-slate-950">
      <div className="mx-auto max-w-[1500px] px-5 py-1.5 max-md:px-3">
        {/* Same width and position as the homepage IPO table: left column of its xl grid, full width below xl. */}
        <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(280px,25%)] xl:gap-6">
        <div className="min-w-0 overflow-hidden rounded-lg border border-slate-700 bg-slate-900">
          <h2 id="closing-today" className="bg-red-600 px-2.5 py-1.5 text-[11px] font-black uppercase leading-4 tracking-wide text-[#fff]">
            Today Closing IPOs
          </h2>
          {/* One column set for the header and every row. Phones: name 30% + 4 × 17.5% (filler gets 0).
              640px+: compact fixed columns right after the name; the last (empty) column takes the remaining width. */}
          <table className="w-full table-fixed tabular-nums">
            <colgroup>
              <col className="w-[30%] sm:w-72" />
              {COLUMNS.map(([label]) => <col key={label} className="w-[17.5%] sm:w-24" />)}
              <col />
            </colgroup>
            <thead>
              <tr className="border-b border-slate-700 text-[10px] font-black uppercase leading-4 tracking-wide">
                <th scope="col" className="px-2 py-0.5 text-left text-slate-400">IPO Name</th>
                {COLUMNS.map(([label, , tone]) => (
                  <th key={label} scope="col" className={`py-0.5 pl-1 pr-2 text-right ${tone}`}>{label}</th>
                ))}
                <th aria-hidden="true" className="p-0" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {rows.map((r) => (
                <tr key={r.slug}>
                  <th scope="row" className="px-2 py-1.5 text-left font-normal">
                    <Link href={`/ipo/${r.slug}`} title={r.name} className={`block truncate text-xs font-black leading-4 hover:underline sm:text-sm sm:leading-5 ${NAME_TONE[r.category]}`}>{r.name}</Link>
                    <span title={`${r.priceBand ?? "—"} · ${r.issueSize ?? "—"}`} className="block truncate text-[10px] font-bold leading-4 text-slate-400 sm:text-xs">
                      {r.priceBand ?? "—"} · {r.issueSize ?? "—"}
                    </span>
                  </th>
                  {COLUMNS.map(([label, key, tone]) => (
                    <td key={label} className={`whitespace-nowrap py-1.5 pl-1 pr-2 text-right text-[11px] font-black sm:text-sm ${r[key] === null ? "text-slate-500" : tone}`}>{metric(r[key])}</td>
                  ))}
                  <td aria-hidden="true" className="p-0" />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </div>
      </div>
    </section>
  );
}
