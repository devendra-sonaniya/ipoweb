"use client";

import Link from "next/link";

export default function MarketNewsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-neutral-200 p-10 text-center">
      <h1 className="text-2xl font-black text-neutral-900">Market News is temporarily unavailable</h1>
      <p className="mt-3 text-neutral-600">Please try again in a moment.</p>
      <div className="mt-6 flex justify-center gap-3">
        <button type="button" onClick={reset} className="rounded-full bg-emerald-800 px-5 py-2 text-sm font-bold text-[#fff] hover:bg-emerald-900">Try again</button>
        <Link href="/" className="rounded-full border border-neutral-300 px-5 py-2 text-sm font-bold text-neutral-800">IPOWEB Home</Link>
      </div>
    </div>
  );
}
