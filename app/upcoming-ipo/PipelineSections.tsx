/**
 * DRHP Filed IPOs and Coming Soon sections for the Upcoming IPO page.
 *
 * IPOWEB has no verified data source for DRHP filing dates, SEBI approval status or expected
 * timelines yet, so both sections show an empty state. Nothing is inferred from other fields:
 * a DRHP link on an IPO record is not a filing date, and DRHP filing is not SEBI approval.
 */

const DRHP_COLUMNS = ["Company", "Type", "DRHP Filing Date", "Issue Size", "Fresh Issue / OFS", "SEBI Approval Status"] as const;

export function DRHPFiledIPOs() {
  return (
    <section aria-labelledby="drhp-filed" className="mb-5 overflow-hidden rounded-xl border border-slate-700/60 bg-slate-900 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-700/60 px-4 py-3">
        <h2 id="drhp-filed" className="text-lg font-black">DRHP Filed IPOs</h2>
        <p className="text-xs text-slate-400">DRHP filing does not mean SEBI approval.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <caption className="sr-only">Companies that have filed a Draft Red Herring Prospectus</caption>
          <thead className="bg-slate-950">
            <tr className="text-left text-[11px] font-black uppercase tracking-wide text-slate-400">
              {DRHP_COLUMNS.map((c) => <th key={c} scope="col" className="px-4 py-3">{c}</th>)}
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-slate-700/60">
              <td colSpan={DRHP_COLUMNS.length} className="px-4 py-6 text-center text-slate-400">No verified DRHP filings to show yet.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function ComingSoonIPOs() {
  return (
    <section aria-labelledby="coming-soon" className="rounded-xl border border-slate-700/60 bg-slate-900 p-4 shadow-sm">
      <h2 id="coming-soon" className="text-lg font-black">Coming Soon</h2>
      <p className="mt-1 text-xs leading-5 text-slate-400">IPOs expected to launch, with timeline, estimated issue size, latest update and source.</p>
      <p className="mt-4 rounded-lg border border-dashed border-slate-700 px-3 py-6 text-center text-sm text-slate-400">No verified upcoming launches to show yet.</p>
    </section>
  );
}
