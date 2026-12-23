// Typing in the shell's search box renders the search and nothing else: its text has a context of its own
// (WorkspaceProvider useSearchText), so the page's many readers of the workspace are left alone. Counted on React's own
// commits, through the hook its developer tools use, which a production build calls too.
import { expect, test } from "../helpers";

declare global {
  interface Window { __rendered: number }
}

test("a keystroke in the search box does not render the page", async ({ page }) => {
  await page.addInitScript(() => {
    type Fiber = { tag: number; flags: number; child: Fiber | null; sibling: Fiber | null; alternate: Fiber | null };
    // Function components (tag 0, 11 forwardRef, 15 memo) that ran in this commit; an untouched subtree keeps its fibers.
    const ran = (f: Fiber | null): number => {
      let n = 0;
      for (let x = f; x; x = x.sibling) {
        if ([0, 11, 15].includes(x.tag) && (x.flags & 1) === 1) n++;
        if (!x.alternate || x.child !== x.alternate.child) n += ran(x.child);
      }
      return n;
    };
    window.__rendered = 0;
    Object.assign(window, {
      __REACT_DEVTOOLS_GLOBAL_HOOK__: {
        supportsFiber: true, renderers: new Map(), inject: () => 1, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {},
        onCommitFiberRoot: (_id: number, root: { current: Fiber }) => { window.__rendered += ran(root.current.child); },
      },
    });
  });
  await page.goto("/acme/overview");
  await page.getByRole("button", { name: "Open search" }).click();
  const box = page.locator("#nh-search");
  await expect(box).toBeFocused();
  await page.waitForTimeout(500); // the open animation's own renders are over
  await page.evaluate(() => { window.__rendered = 0; });
  for (const key of "weld") await box.press(key);
  await expect(box).toHaveValue("weld");
  const perKey = (await page.evaluate(() => window.__rendered)) / 4;
  expect(perKey).toBeGreaterThan(0); // the hook counts
  expect(perKey).toBeLessThan(20);
});
