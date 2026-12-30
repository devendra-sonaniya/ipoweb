/**
 * Bundled fonts for Web Story images: Noto Sans (Latin incl. ₹) and Noto Sans Devanagari (Hindi),
 * SIL Open Font License 1.1 (see fonts/OFL-*.txt). Images are rendered with ONLY these fonts, so the
 * output is the same on macOS, Linux CI and any build server, whatever fonts the system has.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Next to this file when run as a script; under the project root when bundled into a Next.js server
// route (the publish route ships these files via outputFileTracingIncludes in next.config.ts).
const FONT_DIR_CANDIDATES = [join(dirname(fileURLToPath(import.meta.url)), "fonts"), join(process.cwd(), "scripts", "web-stories", "fonts")];
export const FONT_DIR = FONT_DIR_CANDIDATES.find((d) => existsSync(join(d, "NotoSans-Bold.ttf"))) ?? FONT_DIR_CANDIDATES[0];
/** SVG/CSS font stack: Latin first, Devanagari for Hindi characters. */
export const FONT_STACK = "'Noto Sans', 'Noto Sans Devanagari', sans-serif";

const fontFiles = () => readdirSync(FONT_DIR).filter((f) => f.endsWith(".ttf")).map((f) => join(FONT_DIR, f));

/**
 * Points fontconfig (used by sharp/librsvg) at the bundled fonts only. Must run before the first image
 * with text is rendered in this process. Returns the config path.
 */
export function applyBundledFonts() {
  const dir = join(tmpdir(), "ipoweb-web-story-fonts");
  mkdirSync(join(dir, "cache"), { recursive: true });
  const conf = join(dir, "fonts.conf");
  writeFileSync(conf, `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>${FONT_DIR}</dir>
  <cachedir>${join(dir, "cache")}</cachedir>
  <alias><family>sans-serif</family><prefer><family>Noto Sans</family><family>Noto Sans Devanagari</family></prefer></alias>
</fontconfig>
`);
  process.env.FONTCONFIG_FILE = conf;
  // Use Pango's fontconfig backend everywhere (default on Linux; macOS would otherwise use system CoreText
  // fonts), so images are identical on every machine and never depend on installed fonts.
  process.env.PANGOCAIRO_BACKEND = "fc";
  return conf;
}

/* ---- Character coverage (TrueType cmap formats 4 and 12) ---- */
function cmapCodepoints(buffer) {
  const tables = buffer.readUInt16BE(4);
  let cmap = -1;
  for (let i = 0; i < tables; i++) {
    const rec = 12 + i * 16;
    if (buffer.toString("latin1", rec, rec + 4) === "cmap") cmap = buffer.readUInt32BE(rec + 8);
  }
  if (cmap < 0) throw new Error("Font has no cmap table.");
  const points = new Set();
  const subtables = buffer.readUInt16BE(cmap + 2);
  for (let i = 0; i < subtables; i++) {
    const platform = buffer.readUInt16BE(cmap + 4 + i * 8);
    const encoding = buffer.readUInt16BE(cmap + 6 + i * 8);
    if (!(platform === 3 && (encoding === 1 || encoding === 10)) && platform !== 0) continue;
    const off = cmap + buffer.readUInt32BE(cmap + 8 + i * 8);
    const format = buffer.readUInt16BE(off);
    if (format === 4) {
      const segX2 = buffer.readUInt16BE(off + 6);
      const ends = off + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
      for (let s = 0; s < segX2 / 2; s++) {
        const end = buffer.readUInt16BE(ends + s * 2), start = buffer.readUInt16BE(starts + s * 2);
        const delta = buffer.readInt16BE(deltas + s * 2), rangeOffset = buffer.readUInt16BE(ranges + s * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let glyph;
          if (rangeOffset === 0) glyph = (c + delta) & 0xffff;
          else {
            const at = ranges + s * 2 + rangeOffset + (c - start) * 2;
            glyph = buffer.readUInt16BE(at);
            if (glyph) glyph = (glyph + delta) & 0xffff;
          }
          if (glyph) points.add(c);
        }
      }
    } else if (format === 12) {
      const groups = buffer.readUInt32BE(off + 12);
      for (let g = 0; g < groups; g++) {
        const start = buffer.readUInt32BE(off + 16 + g * 12), end = buffer.readUInt32BE(off + 20 + g * 12);
        for (let c = start; c <= end; c++) points.add(c);
      }
    }
  }
  return points;
}

let covered = null;
/** Every code point some bundled font can draw. */
export function coveredCodepoints() {
  if (!covered) {
    covered = new Set();
    for (const file of fontFiles()) for (const c of cmapCodepoints(readFileSync(file))) covered.add(c);
  }
  return covered;
}

/** Characters in `text` that no bundled font can draw (whitespace and joiners ignored). */
export function uncoveredCharacters(text) {
  const have = coveredCodepoints();
  const missing = new Set();
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (/\s/.test(ch) || cp === 0x200c || cp === 0x200d) continue;
    if (!have.has(cp)) missing.add(ch);
  }
  return [...missing];
}
