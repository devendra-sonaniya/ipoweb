import Image from "next/image";
import Link from "next/link";

const FEATURES = ["IPO Tracking", "IPO GMP", "Market News"] as const;

/** IPOWEB house ad for the homepage sidebar (internal link only; always navy in both themes). */
export function IPOWEBPromo() {
  return (
    <aside aria-label="IPOWEB.IN promotion" className="ipoweb-navy relative min-w-0 overflow-hidden rounded-xl border border-green-500/30 bg-gradient-to-br from-[#0b1736] via-[#0d1f47] to-[#0a2a2a] p-4 shadow-sm">
      <span className="absolute right-3 top-2 text-[9px] font-black uppercase tracking-[0.18em] text-slate-400">IPOWEB Ad</span>

      <div className="flex items-center gap-2.5">
        <Image src="/icon.jpg" alt="IPOWEB logo" width={36} height={36} className="h-9 w-9 shrink-0 rounded-lg object-contain ring-1 ring-white/15" />
        <span className="text-lg font-black tracking-tight text-white">
          <span className="text-green-400">IPO</span>WEB.IN
        </span>
      </div>

      <p className="mt-3 text-[15px] font-black leading-snug text-white">India&apos;s IPO &amp; Market Intelligence Platform</p>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
        Track IPOs, GMP, Subscription, Listing Gains and Market News — All in One Place.
      </p>

      <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="IPOWEB features">
        {FEATURES.map((feature) => (
          <li key={feature} className="rounded-full border border-green-500/30 bg-green-500/10 px-2.5 py-1 text-[11px] font-bold text-green-300">
            {feature}
          </li>
        ))}
      </ul>

      <Link
        href="/ipo-gmp"
        className="mt-4 flex min-h-11 w-full items-center justify-center rounded-lg bg-green-500 px-4 py-2.5 text-sm font-black uppercase tracking-wide text-slate-950 transition hover:bg-green-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b1736]"
      >
        Explore IPOWEB <span aria-hidden="true" className="ml-1">→</span>
      </Link>
    </aside>
  );
}
