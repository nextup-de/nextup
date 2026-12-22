// The Activity page of a project: a comment lands on top of the feed and the box is empty again. Demo mode.
import { addPages, expect, test } from "../helpers";

test("a comment lands on the project's activity and the box is empty again", async ({ page }) => {
  await page.goto("/acme");
  // The project's manager may add a page to it.
  await page.getByRole("button", { name: "Dev", exact: true }).click();
  await page.getByRole("dialog", { name: "Demo controls" }).getByRole("button", { name: "Manager", exact: true }).click();
  await page.keyboard.press("Escape");
  await addPages(page, "/acme/projects/pj2", ["Activity"]);
  await page.getByRole("navigation").getByRole("link", { name: /^Activity/ }).first().click();
  const box = page.getByRole("textbox", { name: "Comment", exact: true });
  await expect(page.getByRole("button", { name: "Comment", exact: true })).toHaveCount(0);
  await box.fill("  The first line runs since this morning.  ");
  await page.getByRole("button", { name: "Comment", exact: true }).click();
  await expect(box).toHaveValue("");
  await expect(page.getByRole("main").getByRole("listitem").first()).toContainText("The first line runs since this morning.");
});
