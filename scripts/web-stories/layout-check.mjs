/**
 * Text-fit check for the HTML text of each story page, measured with the real Noto fonts (Pango via
 * sharp) at the sizes used by the story CSS. Finds pages whose text would be cut off at the bottom on
 * phone and desktop proportions. Wrapping mirrors the CSS (word wrap, overflow-wrap:anywhere).
 *
 * Sizes mirror CSS in story.mjs (vh/vw units). Regular-weight text is measured with Noto SemiBold
 * (slightly wider), so results are on the safe side.
 */
import sharp from "sharp";
import { applyBundledFonts } from "./fonts.mjs";
import { storyPages } from "./story.mjs";

applyBundledFonts();

/** Width/height of the story viewport. AMP shows a 9:16 panel on desktop. */
export const VIEWPORTS = [
  { name: "phone 360×740", width: 360, height: 740 },
  { name: "phone 375×667", width: 375, height: 667 },
  { name: "phone 390×844", width: 390, height: 844 },
  { name: "phone 412×915", width: 412, height: 915 },
  { name: "phone 430×932", width: 430, height: 932 },
  { name: "desktop panel 506×900", width: 506, height: 900 },
];

// Must match CSS in story.mjs (checked by tests).
export const LAYOUT = {
  padTopVh: 20, padBottomVh: 18, padSideVw: 7, gapVh: 2.2, rowGapVh: 1.4, rowPadVh: 1.2, rowColGapVw: 4,
  styles: {
    kicker: { vh: 2.4, weight: "ExtraBold", lh: null, upper: true, spacingEm: 0.08 },
    h1: { vh: 5.6, weight: "ExtraBold", lh: 1.08 },
    "h1-m": { vh: 4.6, weight: "ExtraBold", lh: 1.08 },
    "h1-s": { vh: 3.3, weight: "ExtraBold", lh: 1.08 },
    h2: { vh: 4.2, weight: "ExtraBold", lh: 1.12 },
    p: { vh: 2.5, weight: "SemiBold", lh: 1.4 },
    big: { vh: 7, weight: "ExtraBold", lh: 1 },
    note: { vh: 1.9, weight: "SemiBold", lh: 1.45 },
    dt: { vh: 2.4, weight: "SemiBold", lh: null },
    dd: { vh: 2.6, weight: "ExtraBold", lh: null },
  },
};

const markup = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const decode = (t) => t.replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
const cache = new Map();

/** Rendered size of text at a font size (px), wrapped at `width` px when given. */
async function measure(text, style, px, width) {
  const s = LAYOUT.styles[style];
  const body = s.upper ? text.toUpperCase() : text;
  const spacing = s.spacingEm ? Math.round(s.spacingEm * px * 1024) : 0;
  const key = `${style}|${px.toFixed(2)}|${width ?? "-"}|${body}`;
  if (cache.has(key)) return cache.get(key);
  const content = spacing ? `<span letter_spacing="${spacing}">${markup(body)}</span>` : markup(body);
  const options = { text: `<span foreground="white">${content}</span>`, font: `Noto Sans ${s.weight} ${px.toFixed(2)}`, dpi: 72, rgba: true, ...(width ? { width: Math.floor(width), wrap: "word-char" } : {}) };
  const { info } = await sharp({ text: options }).png().toBuffer({ resolveWithObject: true });
  const result = { width: info.width, height: info.height };
  cache.set(key, result);
  return result;
}

/** Height (px) of a text block with CSS line-height applied, plus any word wider than `width`. */
async function block(text, style, vh, width) {
  const s = LAYOUT.styles[style];
  const px = s.vh * vh;
  const natural = (await measure("Hg", style, px)).height; // one line at the font's natural line height
  const wrapped = await measure(text, style, px, width);
  const lines = Math.max(1, Math.round(wrapped.height / natural));
  const lineHeight = s.lh ? s.lh * px : natural;
  const wide = [];
  for (const word of new Set(text.split(/\s+/).filter(Boolean))) if ((await measure(word, style, px)).width > width + 1) wide.push(word);
  return { height: lines * lineHeight, lines, wide };
}

/** Parses the top-level children of a page's text layer (the structure produced by storyPages). */
export function pageBlocks(html) {
  const blocks = [];
  const re = /<p class="kicker[^"]*">([\s\S]*?)<\/p>|<h1(?: class="(h1-[ms])")?>([\s\S]*?)<\/h1>|<h2>([\s\S]*?)<\/h2>|<p class="big">([\s\S]*?)<\/p>|<p class="note">([\s\S]*?)<\/p>|<p>([\s\S]*?)<\/p>|<dl class="rows">([\s\S]*?)<\/dl>/g;
  for (const m of html.matchAll(re)) {
    if (m[1] !== undefined) blocks.push({ style: "kicker", text: decode(m[1]) });
    else if (m[3] !== undefined) blocks.push({ style: m[2] ?? "h1", text: decode(m[3]) });
    else if (m[4] !== undefined) blocks.push({ style: "h2", text: decode(m[4]) });
    else if (m[5] !== undefined) blocks.push({ style: "big", text: decode(m[5]) });
    else if (m[6] !== undefined) blocks.push({ style: "note", text: decode(m[6]) });
    else if (m[7] !== undefined) blocks.push({ style: "p", text: decode(m[7]) });
    else blocks.push({ style: "rows", rows: [...m[8].matchAll(/<dt>([\s\S]*?)<\/dt><dd>([\s\S]*?)<\/dd>/g)].map((r) => [decode(r[1]), decode(r[2])]) });
  }
  return blocks;
}

/** Layout result for every page × viewport. ok=false when text overflows or a word is too wide. */
export async function checkStoryLayout(input) {
  return checkPagesLayout(storyPages(input));
}

/** Same check for any story pages ([id, text-layer html] pairs using the story CSS classes), e.g. News stories. */
export async function checkPagesLayout(pages) {
  const results = [];
  for (const vp of VIEWPORTS) {
    const vh = vp.height / 100, vw = vp.width / 100;
    const width = vp.width - 2 * LAYOUT.padSideVw * vw;
    const available = vp.height - (LAYOUT.padTopVh + LAYOUT.padBottomVh) * vh;
    for (const [id, html] of pages) {
      let used = 0;
      const wide = [];
      const clipped = []; // single-line values too wide to fit next to their label

      const blocks = pageBlocks(html);
      for (const b of blocks) {
        if (b.style === "rows") {
          for (const [dt, dd] of b.rows) {
            // CSS: values never wrap (white-space:nowrap, no shrinking); labels wrap in the remaining width.
            const ddPx = LAYOUT.styles.dd.vh * vh;
            const ddW = (await measure(dd, "dd", ddPx)).width;
            const colGap = LAYOUT.rowColGapVw * vw;
            const dtWidth = width - colGap - ddW;
            if (dtWidth < width * 0.25) clipped.push(dd);
            const a = await block(dt, "dt", vh, Math.max(dtWidth, width * 0.25));
            const ddHeight = (await measure("Hg", "dd", ddPx)).height;
            used += Math.max(a.height, ddHeight) + LAYOUT.rowPadVh * vh + 1;
          }
          used += Math.max(0, b.rows.length - 1) * LAYOUT.rowGapVh * vh;
        } else {
          const r = await block(b.text, b.style, vh, width);
          used += r.height;
          wide.push(...r.wide);
        }
      }
      used += Math.max(0, blocks.length - 1) * LAYOUT.gapVh * vh;
      // Words wider than the screen are broken by CSS overflow-wrap:anywhere (measured the same way here), so
      // they are reported for information but are not clipped.
      results.push({ viewport: vp.name, page: id, used: Math.round(used), available: Math.round(available), wide: [...new Set(wide)], clipped: [...new Set(clipped)], ok: used <= available && clipped.length === 0 });
    }
  }
  return results;
}
