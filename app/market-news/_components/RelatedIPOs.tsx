import Link from "next/link";
import type { RelatedIpo } from "@/lib/relatedIposView";

const typeLabel = (type: string) => (/\bSME\b/i.test(type) ? "SME IPO" : /mainboard/i.test(type) ? "Mainboard IPO" : "IPO");

/** "Related IPOs" on a news article: links to the IPO detail pages the admin selected (none → hidden). */
export function RelatedIPOs({ ipos }: { ipos: RelatedIpo[] }) {
  if (!ipos.length) return null;
  return (
    <section aria-labelledby="related-ipos" className="mt-6">
      <h2 id="related-ipos" className="text-base font-black text-neutral-900">Related IPOs</h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {ipos.map((ipo) => (
          <li key={ipo.id}>
            <Link href={`/ipo/${ipo.slug}`} className="inline-flex items-baseline gap-1.5 rounded-full border border-emerald-200 px-4 py-1.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">
              {ipo.name} IPO <span className="text-xs font-medium text-neutral-500">{typeLabel(ipo.type)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
