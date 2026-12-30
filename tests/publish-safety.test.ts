import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { publishSafetyProblems } from "./helpers/publishSafety";

/*
 * Publish-safety check on isolated temporary fixtures. Each test builds its own directory under the OS temp
 * folder and removes only that directory. The real working tree is checked by `npm run check:publish-safety`.
 */
const BRAND = [1, 2, 3, 4, 5, 6].flatMap((n) => [`mainboard-${n}.webp`, `sme-${n}.webp`]);

function withFixture(files: string[], fn: (root: string) => void) {
  const root = mkdtempSync(join(tmpdir(), "ipoweb-publish-safety-"));
  try {
    for (const f of files) {
      mkdirSync(dirname(join(root, f)), { recursive: true });
      writeFileSync(join(root, f), "fixture");
    }
    fn(root);
  } finally {
    rmSync(root, { recursive: true, force: true }); // only the temporary directory created above
  }
}
const brand = BRAND.map((f) => `public/web-stories/_brand/${f}`);

test("clean tree: only the 12 brand backgrounds → no problems", () => {
  withFixture([...brand, "public/icon.jpg", "data/faqs.json", "scripts/web-stories/examples/local-visual-test-ipo.json"], (root) => {
    assert.deepEqual(publishSafetyProblems(root), []);
  });
});

test("no public/web-stories at all → no problems (nothing to ship)", () => {
  withFixture(["public/icon.jpg"], (root) => assert.deepEqual(publishSafetyProblems(root), []));
});

test("a static test story build in public/web-stories is flagged", () => {
  withFixture([...brand, "public/web-stories/ipoweb-local-test-limited/index.html", "public/web-stories/ipoweb-local-test-limited/poster.jpg"], (root) => {
    assert.deepEqual(publishSafetyProblems(root), ["public/web-stories/ipoweb-local-test-limited (static story builds are not published; stories live in the database)"]);
  });
});

test("obsolete static sitemap and registry are flagged", () => {
  withFixture([...brand, "public/sitemap-stories.xml", "data/web-stories.json"], (root) => {
    assert.deepEqual(publishSafetyProblems(root), ["public/sitemap-stories.xml (obsolete; remove before committing)", "data/web-stories.json (obsolete; remove before committing)"]);
  });
});

test("unexpected files in _brand and a missing _brand folder are flagged", () => {
  withFixture([...brand, "public/web-stories/_brand/mainboard-7.webp", "public/web-stories/_brand/logo.png"], (root) => {
    assert.deepEqual(publishSafetyProblems(root).sort(), ["unexpected brand file logo.png", "unexpected brand file mainboard-7.webp"]);
  });
  withFixture(["public/web-stories/some-story/index.html"], (root) => {
    assert.deepEqual(publishSafetyProblems(root), [
      "public/web-stories/some-story (static story builds are not published; stories live in the database)",
      "public/web-stories/_brand is missing (slide backgrounds used by published stories)",
    ]);
  });
});

test("same three problems as the current working tree's leftovers are all reported together", () => {
  withFixture([...brand, "public/web-stories/ipoweb-local-test-limited/index.html", "public/sitemap-stories.xml", "data/web-stories.json"], (root) => {
    assert.equal(publishSafetyProblems(root).length, 3);
  });
});

test("the check is read-only: running it changes nothing in the fixture", () => {
  withFixture([...brand, "public/sitemap-stories.xml"], (root) => {
    const before = JSON.stringify(publishSafetyProblems(root));
    assert.equal(JSON.stringify(publishSafetyProblems(root)), before);
  });
});
