// Decision Q1.7: on the last look a member chooses to post an idea by name instead of their handle. Everything they
// do on that case afterwards carries the same name, so the case never links the two. In demo mode.
import { answerCoach, answerRail, DEVELOP, DEVELOP_MORE, expect, publishTo, raisedCaseId, raiseLine, test, yourMove } from "../helpers";

test("a member posts one idea by name; the case and its later events carry the name, not the handle", async ({ page }) => {
  const title = "Forklift charging point blocks the fire exit";
  await page.goto("/acme/raise");
  await raiseLine(page, title);
  await answerCoach(page, DEVELOP);
  await answerCoach(page, DEVELOP_MORE);
  await answerRail(page);

  await page.getByRole("button", { name: "Publish", exact: true }).click(); // the page's one Publish, under the latest reply
  const look = page.getByRole("dialog", { name: "Last look before it goes out" });
  const posting = look.getByTestId("raise-posting");
  await expect(posting).toBeVisible({ timeout: 30_000 });
  // The company preselects the handle.
  await expect(posting.getByTestId("raise-posting-handle")).toBeChecked();
  await expect(posting).toContainText("Nobody learns who you are");
  // The choice fits a phone.
  await page.setViewportSize({ width: 390, height: 844 });
  await posting.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await posting.getByTestId("raise-posting-name").check();
  await expect(posting).toContainText("read your name");
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/posting-phone.png` });
  await page.setViewportSize({ width: 1280, height: 800 });
  await publishTo(page, "T. Vogel");

  // The case page: raised by name; a withdraw by the same person carries the same name.
  await expect.poll(() => raisedCaseId(page, "Forklift charging point")).not.toBeNull();
  // Read the id before going: /cases/<id> moves on to /idea?id=, and a read during that move is cut off.
  const url = `/acme/cases/${await raisedCaseId(page, "Forklift charging point")}`;
  await page.goto(url);
  const main = page.getByRole("main");
  // The History card names the viewer "You" (Paper, 1 Dec 2026), so the member's own page shows the name where the idea says who chose whom.
  await expect(main).toContainText(/J(onas)?\.? Schmidt chose them when publishing/);
  await expect(main).toContainText("You raised this");
  await (await yourMove(page, "Withdraw")).click();
  await page.getByTestId("case-withdraw-confirm").click();
  await expect(main).toContainText("You withdrew the idea");
  await expect(main).not.toContainText("Anonymous #");

  // Everyone else reads the same history under the name the member posted by, never the handle.
  await page.getByRole("button", { name: "Dev" }).click();
  await page.getByRole("dialog", { name: "Demo controls" }).getByRole("button", { name: "Team leader", exact: true }).click();
  await page.keyboard.press("Escape");
  await page.goto(url);
  await expect(main).toContainText(/J(onas)?\.? Schmidt raised this/);
  await expect(main).toContainText(/J(onas)?\.? Schmidt withdrew the idea/);
  await expect(main).not.toContainText("Anonymous #");
});
