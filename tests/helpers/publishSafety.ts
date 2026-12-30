/**
 * Publish-safety check (test tooling only; not imported by the app).
 *
 * Lists files under `rootDir` that must not be committed or deployed:
 *   - static story builds in public/web-stories/ (stories are served from the database; only _brand/ belongs there)
 *   - unexpected files in public/web-stories/_brand/ (only mainboard-1..6.webp and sme-1..6.webp)
 *   - the obsolete static sitemap and registry (public/sitemap-stories.xml, data/web-stories.json)
 * Read-only: it never creates, changes or deletes anything.
 */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const BRAND_FILE = /^(?:mainboard|sme)-[1-6]\.webp$/;
export const OBSOLETE_FILES = ["public/sitemap-stories.xml", "data/web-stories.json"] as const;

export function publishSafetyProblems(rootDir: string): string[] {
  const problems: string[] = [];
  const dir = join(rootDir, "public/web-stories");
  if (existsSync(dir)) {
    for (const entry of readdirSync(dir)) {
      if (entry === "_brand") continue;
      problems.push(`public/web-stories/${entry} (static story builds are not published; stories live in the database)`);
    }
    const brand = join(dir, "_brand");
    if (existsSync(brand)) {
      for (const f of readdirSync(brand)) if (!BRAND_FILE.test(f)) problems.push(`unexpected brand file ${f}`);
    } else {
      problems.push("public/web-stories/_brand is missing (slide backgrounds used by published stories)");
    }
  }
  for (const legacy of OBSOLETE_FILES) if (existsSync(join(rootDir, legacy))) problems.push(`${legacy} (obsolete; remove before committing)`);
  return problems;
}
