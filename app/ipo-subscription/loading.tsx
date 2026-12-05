export default function SubscriptionLoading() {
  return (
    <main className="min-h-screen bg-slate-950" aria-busy="true" aria-label="Loading IPO subscription status">
      <div className="ipoweb-navy h-56 bg-[#0b1736]" />
      <div className="mx-auto max-w-[1500px] space-y-3 px-5 py-8 max-md:px-3">
        <div className="h-14 animate-pulse rounded-xl bg-slate-900 motion-reduce:animate-none" />
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-900 motion-reduce:animate-none" />)}
        <p className="sr-only">Loading IPO subscription status…</p>
      </div>
    </main>
  );
}
