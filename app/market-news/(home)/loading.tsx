export default function MarketNewsLoading() {
  return (
    <div aria-busy="true" aria-label="Loading market news" className="animate-pulse space-y-8">
      <div className="h-10 w-64 rounded-lg bg-neutral-100" />
      <div className="h-12 max-w-xl rounded-full bg-neutral-100" />
      <div className="aspect-video max-w-3xl rounded-2xl bg-neutral-100" />
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="space-y-3"><div className="aspect-video rounded-xl bg-neutral-100" /><div className="h-4 w-3/4 rounded bg-neutral-100" /><div className="h-4 w-1/2 rounded bg-neutral-100" /></div>)}
      </div>
    </div>
  );
}
