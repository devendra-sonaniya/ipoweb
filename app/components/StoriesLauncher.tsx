"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { WebStory } from "@/lib/webStories";

const PLAYER_JS = "https://cdn.ampproject.org/amp-story-player-v0.js";
const PLAYER_CSS = "https://cdn.ampproject.org/amp-story-player-v0.css";
const SEEN_KEY = "ipoweb-stories-seen";

type Player = HTMLElement & { go?: (storyDelta: number, pageDelta?: number) => void; getStories?: () => unknown[]; load?: () => void };

const SEEN_EVENT = "ipoweb-stories-seen";
const seenSnapshot = () => { try { return localStorage.getItem(SEEN_KEY) ?? "[]"; } catch { return "[]"; } };
const parseSeen = (raw: string): Set<string> => { try { return new Set(JSON.parse(raw) as string[]); } catch { return new Set(); } };
const subscribeSeen = (onChange: () => void) => { window.addEventListener(SEEN_EVENT, onChange); window.addEventListener("storage", onChange); return () => { window.removeEventListener(SEEN_EVENT, onChange); window.removeEventListener("storage", onChange); }; };
function markSeen(slugs: string[]) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...parseSeen(seenSnapshot()), ...slugs])].slice(-200))); } catch { /* storage unavailable: indicator only */ }
  window.dispatchEvent(new Event(SEEN_EVENT));
}

/** Unread = some published story this browser has not opened yet (stored per device only). */
export const hasUnread = (stories: Pick<WebStory, "slug">[], seen: ReadonlySet<string>) => stories.some((s) => !seen.has(s.slug));

/**
 * Header "Stories" button (beside the Contact icon) and the full-screen viewer. The viewer embeds the
 * real, published AMP story pages with Google's official amp-story-player (tap right/left, progress bars,
 * swipe), so story content exists only once. With no published stories the button is hidden in
 * production; in development it shows a clear empty state (no fake stories).
 */
export function StoriesLauncher({ stories, showEmptyState = process.env.NODE_ENV !== "production" }: { stories: WebStory[]; showEmptyState?: boolean }) {
  const [open, setOpen] = useState(false);
  const seenRaw = useSyncExternalStore(subscribeSeen, seenSnapshot, () => null);
  // Server render and first paint show no unread dot; the browser's own "seen" list decides afterwards.
  const unread = seenRaw !== null && hasUnread(stories, parseSeen(seenRaw));
  const [failed, setFailed] = useState(false);
  const player = useRef<Player | null>(null);
  const launcher = useRef<HTMLButtonElement | null>(null);

  const close = useCallback(() => { setOpen(false); launcher.current?.focus(); }, []);

  useEffect(() => {
    if (!open) return;
    if (!document.querySelector(`link[href="${PLAYER_CSS}"]`)) document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: PLAYER_CSS }));
    const ready = () => (player.current as Player | null)?.load?.();
    // The player's own close control (configured below) fires this event.
    const onPlayerClose = () => close();
    const el = player.current;
    el?.addEventListener("amp-story-player-close", onPlayerClose);
    if (!document.querySelector(`script[src="${PLAYER_JS}"]`)) {
      const s = Object.assign(document.createElement("script"), { src: PLAYER_JS, async: true });
      s.onerror = () => setFailed(true);
      s.onload = ready;
      document.head.append(s);
    } else ready();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") player.current?.go?.(0, 1);
      if (e.key === "ArrowLeft") player.current?.go?.(0, -1);
      if (e.key === "ArrowDown" || e.key === "PageDown") player.current?.go?.(1);
      if (e.key === "ArrowUp" || e.key === "PageUp") player.current?.go?.(-1);
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); el?.removeEventListener("amp-story-player-close", onPlayerClose); document.body.style.overflow = overflow; };
  }, [open, stories, close]);

  const [emptyOpen, setEmptyOpen] = useState(false);
  if (!stories.length) {
    if (!showEmptyState) return null;
    return (
      <div className="relative">
        <button type="button" onClick={() => setEmptyOpen((v) => !v)} aria-expanded={emptyOpen} aria-label="IPOWEB Stories: no published stories yet" title="Stories (none published yet)"
          className="flex min-h-12 items-center gap-1.5 rounded-full border border-dashed border-slate-600 px-1.5 text-slate-400 transition active:scale-95 hover:border-slate-400 max-sm:!min-h-10 max-sm:px-1">
          <span className="grid size-9 place-items-center rounded-full bg-slate-800 text-sm max-sm:size-8" aria-hidden="true">▶</span>
          <span className="pr-1.5 text-xs font-black max-sm:hidden">Stories</span>
        </button>
        {emptyOpen ? <p role="status" className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-slate-700 bg-slate-900 p-3 text-sm text-slate-300 shadow-2xl">No published Web Stories yet. Publish one in <strong className="text-white">Admin → Web Stories</strong>; it appears here automatically. (Shown in development only.)</p> : null}
      </div>
    );
  }
  const first = stories[0];
  return (
    <>
      <button
        ref={launcher}
        type="button"
        onClick={() => { markSeen(stories.map((s) => s.slug)); setOpen(true); }}
        aria-haspopup="dialog"
        aria-label={`Open IPOWEB Stories (${stories.length} ${stories.length === 1 ? "story" : "stories"}${unread ? ", new" : ""})`}
        title="IPOWEB Stories"
        className="flex min-h-12 items-center gap-1.5 rounded-full px-1 transition active:scale-95 hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-400 max-sm:!min-h-10 max-sm:px-0.5"
      >
        <span className={`relative grid size-10 place-items-center rounded-full p-[2.5px] max-sm:size-9 ${unread ? "bg-gradient-to-tr from-green-500 via-sky-400 to-yellow-400" : "bg-slate-600"}`}>
          <span className="grid size-full place-items-center overflow-hidden rounded-full border-2 border-[#0b1736] bg-slate-900">
            {/* eslint-disable-next-line @next/next/no-img-element -- tiny poster crop inside the ring */}
            <img src={first.poster} alt="" width={36} height={36} className="size-full object-cover" />
          </span>
          <span className="absolute -bottom-0.5 -right-0.5 grid size-4 place-items-center rounded-full bg-[#0b1736] text-[8px] text-white" aria-hidden="true">▶</span>
          {unread ? <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-[#0b1736] bg-green-500" aria-hidden="true" /> : null}
        </span>
        <span className="pr-1.5 text-xs font-black text-white max-sm:hidden">Stories</span>
      </button>

      {/* Portal to <body>: the header uses backdrop-filter, which would trap a position:fixed overlay inside it. */}
      {open ? createPortal(
        <div role="dialog" aria-modal="true" aria-label="IPOWEB Stories" className="fixed inset-0 z-50 flex items-center justify-center bg-black/90">
          {/* Desktop/tablet: close button outside the story panel. Phones use the player's own close control (top-left), so nothing covers the story's share button. */}
          <button type="button" onClick={close} aria-label="Close stories" className="absolute z-10 grid size-11 place-items-center rounded-full bg-white/15 text-2xl font-bold text-white hover:bg-white/25 max-md:hidden" style={{ right: "max(0.75rem, env(safe-area-inset-right))", top: "max(0.75rem, env(safe-area-inset-top))" }}>×</button>
          <button type="button" onClick={() => player.current?.go?.(-1)} aria-label="Previous story" className="absolute left-3 z-10 hidden size-11 place-items-center rounded-full bg-white/15 text-xl text-white hover:bg-white/25 md:grid">‹</button>
          <button type="button" onClick={() => player.current?.go?.(1)} aria-label="Next story" className="absolute right-3 z-10 hidden size-11 place-items-center rounded-full bg-white/15 text-xl text-white hover:bg-white/25 md:grid">›</button>
          <div className="h-[100dvh] w-full max-w-[calc(100dvh*9/16)] md:h-[92dvh] md:max-w-[calc(92dvh*9/16)] md:overflow-hidden md:rounded-2xl">
            {failed ? (
              <div className="grid h-full place-items-center p-6 text-center text-white">
                <p>Stories could not load right now. <a href={first.url} className="font-bold text-green-400 underline">Open the latest story</a></p>
              </div>
            ) : (
              // amp-story-player is a custom element from the official AMP CDN; each <a> is a published story URL.
              <amp-story-player ref={(el: HTMLElement | null) => { player.current = el as Player | null; }} style={{ width: "100%", height: "100%" }}>
                {/* Official player configuration: a close control at the start (top-left), clear of the story's own buttons. */}
                <script type="application/json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ controls: [{ name: "close", position: "start" }] }) }} />
                {stories.map((s) => <a key={s.slug} href={s.url}><span className="sr-only">{s.type && s.type !== "IPO_AUTO" ? `${s.name}: Web Story` : `${s.name} IPO Web Story`}</span></a>)}
              </amp-story-player>
            )}
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
