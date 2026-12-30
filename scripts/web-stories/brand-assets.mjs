#!/usr/bin/env node
/**
 * Writes the default slide backgrounds used by database-backed stories:
 *   public/web-stories/_brand/{mainboard,sme}-{1..6}.webp  (1080×1920, shapes and colour only, no text)
 * Run again only when the background design changes: node scripts/web-stories/brand-assets.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { SLIDE, slideSvg } from "./story.mjs";

export const BRAND_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "public", "web-stories", "_brand");
/** Public path of a default background (category MAINBOARD | SME, slide 1–6). */
export const brandBackgroundPath = (category, n) => `/web-stories/_brand/${category === "SME" ? "sme" : "mainboard"}-${n}.webp`;

export async function writeBrandAssets(dir = BRAND_DIR) {
  mkdirSync(dir, { recursive: true });
  const written = [];
  for (const category of ["MAINBOARD", "SME"]) for (let n = 1; n <= 6; n++) {
    const file = join(dir, `${category === "SME" ? "sme" : "mainboard"}-${n}.webp`);
    writeFileSync(file, await sharp(Buffer.from(slideSvg(n, { category }))).resize(SLIDE.width, SLIDE.height).webp({ quality: 82 }).toBuffer());
    written.push(file);
  }
  return written;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeBrandAssets().then((files) => console.log(`Wrote ${files.length} brand backgrounds to ${BRAND_DIR}`));
}
