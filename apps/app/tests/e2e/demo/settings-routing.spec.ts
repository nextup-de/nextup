// Settings -> Routing in the demo (sample table, read-only): "Delete route" in the route drawer asks in a dialog
// that must sit above the drawer. Both use the settings scrim; the one rendered later is the one on top.
import { expect, test, vis } from "../helpers";

test("Delete route in the drawer opens its question above the drawer, and its buttons take the click", async ({ page }) => {
  await page.goto("/acme/settings/routing");
  const row = page.locator('[data-testid^="settings-routing-row-"]').filter({ visible: true }).first();
  await row.getByRole("cell").first().getByRole("button").first().click();
  const drawer = page.locator('form[data-testid^="settings-routing-drawer-"]').filter({ visible: true });
  await expect(drawer).toBeVisible();

  await vis(page, "settings-routing-drawer-delete").click();
  const ask = page.getByRole("alertdialog");
  await expect(ask).toBeVisible();

  // The confirm button is the element under its own centre, not the drawer's backdrop (it is disabled in the demo,
  // so the hit test stands in for a click).
  const yes = vis(page, "settings-routing-delete-yes");
  const onTop = await yes.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return hit !== null && (hit === el || el.contains(hit));
  });
  expect(onTop).toBe(true);

  // Cancel takes a real click: the question closes and the drawer stays open.
  await vis(page, "settings-routing-delete-no").click({ timeout: 5_000 });
  await expect(ask).toBeHidden();
  await expect(drawer).toBeVisible();
});

test("the demo's Dev button stands above the route drawer's footer, never on its buttons", async ({ page }) => {
  await page.goto("/acme/settings/routing");
  const row = page.locator('[data-testid^="settings-routing-row-"]').filter({ visible: true }).first();
  await row.getByRole("cell").first().getByRole("button").first().click();
  const drawer = page.locator('form[data-testid^="settings-routing-drawer-"]').filter({ visible: true });
  await expect(drawer).toBeVisible();
  await expect(page.getByRole("button", { name: "Dev" })).toBeVisible();

  // Every button in the footer (Delete, Cancel, Save) is the element under its own centre, not the Dev button.
  const covered = await drawer.evaluate((form) => [...form.querySelectorAll("[data-bottom-bar] button")].filter((b) => {
    const r = b.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !(hit && b.contains(hit));
  }).map((b) => b.textContent));
  expect(await drawer.locator("[data-bottom-bar] button").count()).toBe(3);
  expect(covered, "footer buttons covered by something").toEqual([]);
});
