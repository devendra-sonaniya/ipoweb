import { test } from "node:test";
import assert from "node:assert/strict";
import { isInsideRegions, nextOpenMenu } from "@/app/components/useHeaderMenus";

test("trigger toggles its own menu; another trigger switches menus (one open at a time)", () => {
  assert.equal(nextOpenMenu(null, "apply"), "apply", "open");
  assert.equal(nextOpenMenu("apply", "apply"), null, "same trigger closes");
  assert.equal(nextOpenMenu("apply", "more"), "more", "switching closes the previous menu");
  assert.equal(nextOpenMenu("more", "contact"), "contact");
});

test("outside press closes; presses inside the trigger or panel do not", () => {
  // Minimal DOM-like tree: header > [moreRegion > item], body > main
  const node = (parent: object | null) => ({ parent }) as unknown as Node & { parent: unknown };
  const region = (root: Node) => ({ contains: (n: Node | null) => { for (let c = n as unknown as { parent: unknown } | null; c; c = c.parent as never) if (c === (root as unknown)) return true; return false; } });
  const header = node(null), more = node(header), item = node(more), main = node(null);
  assert.equal(isInsideRegions(item, [region(more)]), true, "menu item click keeps menu");
  assert.equal(isInsideRegions(more, [region(more)]), true, "trigger area");
  assert.equal(isInsideRegions(main, [region(more)]), false, "page click closes");
  assert.equal(isInsideRegions(header, [region(more)]), false, "other header area closes");
  const drawer = node(null), link = node(drawer);
  assert.equal(isInsideRegions(link, [null, region(drawer)]), true, "nav owns trigger + mobile drawer; missing ref tolerated");
  assert.equal(isInsideRegions(null, [region(more)]), false);
});
