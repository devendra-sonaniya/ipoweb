import "server-only";
import { destroyStoryImage, uploadStoryPoster } from "./cloudinary";
import type { PublishDeps } from "./publish";

/** Production implementations of the publish steps (fonts, sharp, Cloudinary, official AMP validator). */
export function productionPublishDeps(): PublishDeps {
  return {
    async layoutProblems(input) {
      const { checkStoryLayout } = await import("@/scripts/web-stories/layout-check.mjs");
      return (await checkStoryLayout(input)).filter((r) => !r.ok)
        .map((r) => `Text does not fit on "${r.page}" (${r.viewport}): ${r.used}/${r.available}px${r.clipped.length ? `; value too wide: ${r.clipped.join(", ")}` : ""}. Shorten the slide text or heading.`);
    },
    uncovered: (text) => {
      // Imported lazily by the caller's module graph; fonts.mjs only reads font files on first use.
      return uncoveredSync(text);
    },
    async renderPoster(svg) {
      const fonts = await import("@/scripts/web-stories/fonts.mjs");
      fonts.applyBundledFonts();
      const { default: sharp } = await import("sharp");
      return sharp(Buffer.from(svg)).resize(960, 1280).jpeg({ quality: 85, mozjpeg: true }).toBuffer();
    },
    uploadPoster: (jpeg, slug) => uploadStoryPoster(jpeg, slug),
    destroyPoster: (publicId) => destroyStoryImage(publicId),
    async validateAmp(html) {
      const amp = (await import("amphtml-validator")).default;
      const validator = await amp.getInstance();
      const result = validator.validateString(html);
      const fmt = (e: { line: number; col: number; message: string; code: string }) => `line ${e.line}:${e.col} ${e.code}: ${e.message}`;
      return { errors: result.errors.filter((e) => e.severity === "ERROR").map(fmt), warnings: result.errors.filter((e) => e.severity !== "ERROR").map(fmt) };
    },
    now: () => new Date(),
    async layoutPageProblems(pages) {
      const { checkPagesLayout } = await import("@/scripts/web-stories/layout-check.mjs");
      return (await checkPagesLayout(pages)).filter((r) => !r.ok)
        .map((r) => `Text does not fit on "${r.page}" (${r.viewport}): ${r.used}/${r.available}px. Shorten the slide text or heading.`);
    },
    checkSourceUrl: (url) => sourceReachable(url),
  };
}

/**
 * Best-effort reachability check of a News source URL (public https hosts only; IP literals and local names are
 * not fetched; redirects are not followed). null = not checked. Never blocks on its own: the gate shows a warning.
 */
export async function sourceReachable(url: string): Promise<boolean | null> {
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  const host = u.hostname.toLowerCase();
  if (u.protocol !== "https:" || /^[\d.]+$/.test(host) || host.includes(":") || host === "localhost" || /\.(local|internal|localhost|lan)$/.test(host) || !host.includes(".")) return null;
  for (const method of ["HEAD", "GET"] as const) {
    const res = await fetch(u, { method, redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(8_000), headers: { "User-Agent": "IPOWEB-WebStories-SourceCheck/1.0" } }).catch(() => null);
    if (!res) continue;
    if (res.status < 400) return true;
    if (method === "HEAD" && [403, 405, 501].includes(res.status)) continue;
    return res.status === 403 || res.status === 429 ? null : false; // bot protection: not a verdict
  }
  return false;
}


let uncoveredFn: ((text: string) => string[]) | null = null;
function uncoveredSync(text: string) {
  if (!uncoveredFn) throw new Error("Font coverage is not loaded.");
  return uncoveredFn(text);
}
/** Loads the font coverage table (call before running the pipeline). */
export async function loadFontCoverage() {
  const fonts = await import("@/scripts/web-stories/fonts.mjs");
  uncoveredFn = fonts.uncoveredCharacters;
}
