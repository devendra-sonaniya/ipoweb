"use client";

import { useEffect } from "react";

/** Records one real page view per browser session per article. */
export function ViewTracker({ slug }: { slug: string }) {
  useEffect(() => {
    const key = `ipoweb-news-viewed:${slug}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1"); } catch { /* storage unavailable: still count */ }
    fetch(`/api/market-news/${encodeURIComponent(slug)}/view`, { method: "POST", keepalive: true }).catch(() => undefined);
  }, [slug]);
  return null;
}
