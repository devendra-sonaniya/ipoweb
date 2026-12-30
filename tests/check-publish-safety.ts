/**
 * npm run check:publish-safety — checks the ACTUAL working tree before committing or deploying.
 * Exits 1 (and lists every file) while anything that must not ship is present. Read-only.
 */
import { publishSafetyProblems } from "./helpers/publishSafety";

const problems = publishSafetyProblems(process.cwd());
if (problems.length) {
  console.error("Publish safety check FAILED. These files must not be committed or deployed:");
  for (const p of problems) console.error(`  - ${p}`);
  console.error("Remove them (or keep them out of git and the Vercel upload) before committing or deploying.");
  process.exit(1);
}
console.log("Publish safety check passed: public/web-stories has only the brand backgrounds; no test builds, obsolete sitemap or registry.");
