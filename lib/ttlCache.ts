/**
 * Small in-process TTL cache with request coalescing (no stale-while-revalidate): an expired entry
 * is never served; concurrent callers share one in-flight load. Survives dev hot reloads.
 */
type Entry = { value?: unknown; expires: number; inflight?: Promise<unknown> };
const g = globalThis as typeof globalThis & { __ipowebTTLCache?: Map<string, Entry> };
const store = (g.__ipowebTTLCache ??= new Map<string, Entry>());

export async function cachedFor<T>(key: string, ttlMs: number, load: () => Promise<T>, now: () => number = Date.now): Promise<T> {
  const entry = store.get(key) ?? { expires: 0 };
  if (entry.value !== undefined && now() < entry.expires) return entry.value as T;
  if (entry.inflight) return entry.inflight as Promise<T>;
  const inflight = load()
    .then((value) => { store.set(key, { value, expires: now() + ttlMs }); return value; })
    .finally(() => { const e = store.get(key); if (e?.inflight === inflight) delete e.inflight; });
  store.set(key, { ...entry, inflight });
  return inflight;
}

/** Test helper. */
export function clearTTLCache() { store.clear(); }
