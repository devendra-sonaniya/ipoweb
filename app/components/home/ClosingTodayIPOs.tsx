import Link from "next/link";
import type { ClosingRow } from "@/lib/closingToday";
import { formatMultiple } from "@/lib/subscriptionView";

const istTime = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const metric = (n: number | null) => formatMultiple(n) ?? "—";

function GMP({ value, percent }: { value: number | null; percent: number | null }) {
  if (value === null) return <span className="text-slate-400">GMP —</span>;
  const tone = value > 0 ? "text-green-500" : value < 0 ? "text-red-500" : "text-slate-400";
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return (
    <span className={`font-black tabular-nums ${tone}`}>
      GMP {value < 0 ? "−" : ""}₹{Math.abs(value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
      {percent !== null ? <span className="ml-1 text-[11px] font-bold">({sign}{Math.abs(percent).toFixed(2)}%)</span> : null}
    </span>
  );
}

/**
 * IPOs whose bidding closes today (IST), one compact row each. GMP is unofficial grey-market data;
 * subscription figures are shown exactly as recorded ("—" when missing), with scope and last update.
 * Hidden when no IPO closes today.
 */
export function ClosingTodayIPOs({ rows }: { rows: ClosingRow[] }) {
  if (!rows.length) return null;
  return (
    <section aria-labelledby="closing-today" className="min-w-0 rounded-xl border border-slate-700/60 bg-slate-900 p-3.5 shadow-sm">
      <h2 id="closing-today" className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-white">
        <span className="size-2 rounded-full bg-yellow-400" aria-hidden="true" />Today Closing IPOs
      </h2>
      <ul className="mt-2 divide-y divide-slate-800">
        {rows.map((r) => (
          <li key={r.slug} className="py-2 text-xs">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <Link href={`/ipo/${r.slug}`} className="min-w-0 truncate text-sm font-bold text-slate-100 hover:text-green-400">{r.name}</Link>
              <span className="whitespace-nowrap text-slate-400">{r.priceBand ?? "—"}</span>
              <GMP value={r.gmp} percent={r.gmpPercent} />
            </div>
            {r.unavailable ? (
              <p className="mt-1 font-semibold text-yellow-400">Subscription data unavailable</p>
            ) : (
              <dl className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 tabular-nums">
                {([["TOTAL", r.total], ["QIB", r.qib], ["NII", r.nii], ["RETAIL", r.retail]] as const).map(([label, value]) => (
                  <div key={label} className="flex gap-1">
                    <dt className="font-bold text-slate-400">{label}:</dt>
                    <dd className={`font-black ${value === null ? "text-slate-500" : "text-slate-100"}`}>{metric(value)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {!r.unavailable && (
              <p className="mt-0.5 text-[10px] text-slate-500">
                {r.scope === "NSE_ONLY" ? <span className="mr-1 rounded bg-slate-800 px-1 font-bold text-slate-300">NSE only</span> : r.scope === "COMBINED" ? <span className="mr-1 rounded bg-slate-800 px-1 font-bold text-slate-300">NSE + BSE</span> : null}
                {r.updatedAt ? `Updated ${istTime(r.updatedAt)} IST` : "Update time not recorded"}
                {r.source ? ` · ${r.source}` : ""}
                {r.stale ? <span className="ml-1 font-bold text-yellow-400">· not updated today</span> : null}
              </p>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[10px] leading-4 text-slate-500">GMP is unofficial grey-market data, not from SEBI, NSE or BSE.</p>
    </section>
  );
}
