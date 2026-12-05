import Link from "next/link";

export default function MarketNewsNotFound() {
  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-neutral-200 p-10 text-center">
      <h1 className="text-2xl font-black text-neutral-900">News article not found</h1>
      <p className="mt-3 text-neutral-600">This article may have been moved, unpublished or never existed.</p>
      <Link href="/market-news" className="mt-6 inline-flex rounded-full bg-emerald-800 px-5 py-2 text-sm font-bold text-[#fff] hover:bg-emerald-900">Browse Market News</Link>
    </div>
  );
}
