// Phone width (runs in the "phone" project only, Pixel 7): every page a person reaches fits the
// screen - nothing scrolls sideways - and publishing an idea works with a thumb.
import type { Locator } from "@playwright/test";
import { addPages, ANSWER, expect, publishIdea, test } from "../helpers";

const PAGES = ["/acme/raise", "/acme/team", "/acme/overview", "/acme/inbox", "/acme/dashboard", "/acme/feed", "/acme/problems", "/acme/projects/pj2"];

for (const path of PAGES) {
  test(`${path} fits a phone screen`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("main")).toBeVisible();
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, "pixels the page is wider than the screen").toBeLessThanOrEqual(1);
  });
}

test("publishing an idea works on a phone", async ({ page }) => {
  await page.goto("/acme/raise");
  await publishIdea(page, "Locker room on line 2 has no working light since Monday");
  await expect(page.getByText(/’s desk/).first()).toBeVisible();
});

test("on a phone a card is dragged by its grip: up its column, then across into Doing", async ({ page }) => {
  await page.goto("/acme");
  await page.getByRole("button", { name: "Dev" }).click();
  await page.getByRole("dialog", { name: "Demo controls" }).getByRole("button", { name: "Manager", exact: true }).click();
  await page.keyboard.press("Escape");
  // A project starts with its Idea and Files; pages are added from the sidebar, at laptop width.
  const phone = page.viewportSize()!;
  await page.setViewportSize({ width: 1280, height: 800 });
  await addPages(page, "/acme/projects/pj2", ["Steps"]);
  await page.setViewportSize(phone);
  await page.goto("/acme/projects/pj2?tab=board");
  const todo = page.getByRole("group", { name: "To do" });
  const card = "Retire the paper job sheet at Ulm";
  const grip = page.getByRole("button", { name: "Move step: " + card, exact: true });
  await expect(grip).toBeVisible();
  await todo.scrollIntoViewIfNeeded(); // the mouse works in screen coordinates: the column has to be on screen

  // Up: hold the grip and drop it on the top half of the first card.
  const from = (await grip.boundingBox())!;
  const first = (await todo.getByRole("article").first().boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(first.x + 40, first.y + 8, { steps: 8 });
  await page.mouse.up();
  await expect(todo.getByRole("article").first()).toContainText(card);

  // Into Doing: on a phone the columns stack, so the card is held and the page scrolled until Doing is under the finger.
  const doing = page.getByRole("group", { name: "Doing" });
  await grip.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const g = (await grip.boundingBox())!;
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
  await page.mouse.down();
  const height = page.viewportSize()!.height;
  for (let k = 0; k < 20 && ((await doing.boundingBox())?.y ?? height) > height / 2; k++) await page.mouse.wheel(0, 200);
  const target = (await doing.boundingBox())!; // anywhere on the column drops into it
  await page.mouse.move(target.x + 40, Math.max(target.y + 20, 140), { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole("group", { name: "Doing" }).getByRole("article").filter({ hasText: card })).toHaveCount(1);
});

test("on a phone the Dev button never sits on the inbox's move bar, and steps aside for its More sheet", async ({ page }) => {
  await page.goto("/acme/inbox");
  await page.getByRole("button", { name: "Dev" }).click();
  await page.getByRole("dialog", { name: "Demo controls" }).getByRole("button", { name: "Team leader", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.goto("/acme/inbox?id=c1");
  const bar = page.getByTestId("your-move-bar").filter({ visible: true });
  await expect(bar).toBeVisible();

  // Every button in the bar is the element under its own centre, not the Dev button.
  const covered = await bar.evaluate((el) => [...el.querySelectorAll("button")].filter((b) => {
    const r = b.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !(hit && b.contains(hit));
  }).map((b) => b.textContent));
  expect(covered, "bar buttons covered by something").toEqual([]);

  await page.getByTestId("your-move-bar-more").click();
  await expect(page.getByRole("dialog", { name: "More" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Dev" })).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Dev" })).toBeVisible();
});

test("on a phone the demo controls leave every button the story needs free", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/demo");
  const controls = page.getByRole("group", { name: "Demo controls" });
  const take = async (name: string) => {
    const step = controls.getByRole("button", { name, exact: true });
    await expect(step).toBeEnabled({ timeout: 30_000 });
    await step.click();
  };
  // Free: the middle and the corners of the button belong to it, not to the controls or the Dev button.
  const free = async (button: Locator) => {
    await expect(button).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => button.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [[0.5, 0.5], [0.1, 0.2], [0.9, 0.2], [0.1, 0.8], [0.9, 0.8]].every(([x, y]) => el.contains(document.elementFromPoint(r.x + r.width * x, r.y + r.height * y)));
    }), { message: "covered: " + button }).toBe(true);
  };

  await take("Fill sample idea");
  await free(page.getByRole("button", { name: "Ask NextUp" }));
  await take("Send to NextUp");
  await take("First answer");
  await free(page.getByRole("textbox", { name: ANSWER }));
  await free(page.getByRole("button", { name: "Send", exact: true }));
  for (const name of ["Send answer", "Second answer", "Send answer"]) await take(name);
  await free(page.getByRole("button", { name: "Publish", exact: true }));
  await take("Preview");
  await free(page.getByRole("button", { name: "Choose a desk" }));
  await take("Find receiver");
  await free(page.getByTestId("raise-sent").locator("..").getByRole("button", { name: "Close", exact: true }).last());
  await take("Switch to team leader");
  await take("Open the idea");
  await free(page.getByRole("button", { name: "Set up project" }));
  await page.getByRole("button", { name: "Set up project" }).click();
  await expect(page).toHaveURL(/\?setup=1$/);
  const setup = page.getByRole("dialog", { name: "Set up project" });
  await free(setup.getByRole("button", { name: "Cancel" }));
  await free(setup.getByRole("button", { name: "Cancel" }).locator("~ button").last());
});
