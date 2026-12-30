#!/usr/bin/env node
/**
 * IPOWEB Web Story generator.
 *
 *   node scripts/web-stories/generate.mjs <input.json> [--out public] [--preview]
 *
 * Writes:
 *   <out>/web-stories/<slug>/index.html      AMP Web Story (6 pages)
 *   <out>/web-stories/<slug>/slide-1..6.webp 1080×1920 background art
 *   <out>/web-stories/<slug>/poster.jpg      960×1280 poster (thumbnail)
 *   <out>/sitemap-stories.xml                story URL added or updated (lastmod = updated_at)
 *
 * Reads only the input file; nothing is fetched or sent anywhere. Images are encoded with sharp
 * (already installed as a Next.js dependency).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { uncoveredCharacters, applyBundledFonts } from "./fonts.mjs";
import { checkStoryLayout } from "./layout-check.mjs";
import { POSTER, posterSvg, renderStoryHtml, SITE_URL, SLIDE, slideSvg, storyFacts, upsertStoriesSitemap, validateStoryInput, visibleText } from "./story.mjs";

// Render image text with the bundled Noto fonts only (identical output on macOS and Linux).
applyBundledFonts();

/** Fictional/test slugs: every input in scripts/web-stories/examples/. They can never be published (only previewed). */
const EXAMPLES_DIR = join(dirname(fileURLToPath(import.meta.url)), "examples");
export const EXAMPLE_SLUGS = new Set(
  readdirSync(EXAMPLES_DIR).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(EXAMPLES_DIR, f), "utf8")).slug).filter(Boolean),
);
const PROJECT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PUBLIC_DIR = join(PROJECT_DIR, "public");


/**
 * Generates one story into outDir (local tool). Returns the written file paths. Throws with all input problems.
 *
 * Publishing happens only in Admin → Web Stories (MongoDB is the single published-story source), so a
 * normal build can NOT be written into public/: use --out <folder> to inspect/validate a build, or
 * --preview for a local, noindex preview in public/ (never listed, never in any sitemap).
 */
export async function generateStory(rawInput, outDir, options = {}) {
  const preview = Boolean(options.preview);
  if (resolve(outDir) === PUBLIC_DIR && !preview) throw new Error("Stories are published from Admin → Web Stories. Use --preview for a local preview, or --out <other folder> to inspect a build.");
  const problems = validateStoryInput(rawInput);
  if (problems.length) throw new Error(`Invalid story input:\n- ${problems.join("\n- ")}`);
  const input = rawInput;
  const slides = Array.from({ length: 6 }, (_, i) => slideSvg(i + 1, input));
  const poster = posterSvg(input);
  const html = renderStoryHtml(input, { preview });
  // Never write an image or page with a character the bundled fonts cannot draw (it would render as a box).
  const missing = uncoveredCharacters([...slides, poster, html].map(visibleText).join(" "));
  if (missing.length) throw new Error(`Characters not covered by the bundled fonts: ${missing.map((c) => `"${c}" (U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")})`).join(", ")}`);

  // Never write a story whose text would be cut off on a phone or the desktop panel.
  const tooTall = (await checkStoryLayout(input)).filter((r) => !r.ok);
  if (tooTall.length) throw new Error(`Story text does not fit:\n- ${tooTall.map((r) => `${r.page} on ${r.viewport}: ${r.used}/${r.available}px${r.wide.length ? `, word too wide: ${r.wide.join(", ")}` : ""}`).join("\n- ")}`);

  const dir = join(outDir, "web-stories", input.slug);
  mkdirSync(dir, { recursive: true });
  const written = [];
  const write = (name, data) => { const path = join(dir, name); writeFileSync(path, data); written.push(path); };

  for (let n = 1; n <= 6; n++) {
    const webp = await sharp(Buffer.from(slides[n - 1])).resize(SLIDE.width, SLIDE.height).webp({ quality: 82 }).toBuffer();
    write(`slide-${n}.webp`, webp);
  }
  write("poster.jpg", await sharp(Buffer.from(poster)).resize(POSTER.width, POSTER.height).jpeg({ quality: 85, mozjpeg: true }).toBuffer());
  write("index.html", html);

  if (!preview) {
    const sitemapPath = join(outDir, "sitemap-stories.xml");
    const existing = existsSync(sitemapPath) ? readFileSync(sitemapPath, "utf8") : "";
    writeFileSync(sitemapPath, upsertStoriesSitemap(existing, { loc: storyFacts(input).storyUrl, lastmod: input.updated_at }));
    written.push(sitemapPath);
  }

  return written;
}

async function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  const outIndex = args.indexOf("--out");
  const preview = args.includes("--preview");
  const outDir = resolve(outIndex >= 0 && args[outIndex + 1] ? args[outIndex + 1] : join(dirname(fileURLToPath(import.meta.url)), "..", "..", "public"));
  if (!file) {
    console.error("Usage: node scripts/web-stories/generate.mjs <input.json> [--out <dir>] [--preview]");
    process.exit(2);
  }
  try {
    const input = JSON.parse(readFileSync(resolve(file), "utf8"));
    const files = await generateStory(input, outDir, { preview });
    console.log(preview ? `PREVIEW (local only, noindex; sitemap and registry not changed): /web-stories/${input.slug}` : `Story written: ${SITE_URL}/web-stories/${input.slug}`);
    for (const f of files) console.log(`  ${f}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

// Run only as a command (not when imported by tests).
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
