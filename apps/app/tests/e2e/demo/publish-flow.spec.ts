// Publishing from the raise page (Kevin, 5 Dec 2026): once the idea is ready the dock is one large Publish with Keep
// editing beside it, not the field; the last look has Back on the right and says who sees what only on asking; and
// while NextUp finds the desk a window in the middle says so, with no dock under it. In demo mode.
import { ANSWER, answerCoach, answerRail, DEVELOP, DEVELOP_MORE, expect, raiseLine, test } from "../helpers";

test("ready: Publish and Keep editing in the dock, Back in the last look, finding the desk in the middle", async ({ page }) => {
  await page.goto("/acme/raise");
  await raiseLine(page, "Forklift charging point blocks the fire exit");
  await answerCoach(page, DEVELOP);
  await answerCoach(page, DEVELOP_MORE);
  await answerRail(page);

  const publish = page.getByRole("button", { name: "Publish", exact: true });
  const field = page.getByRole("textbox", { name: ANSWER });
  const keep = page.getByRole("button", { name: "Keep editing", exact: true });
  await expect(publish).toBeVisible({ timeout: 30_000 });
  await expect(keep).toBeVisible();
  await expect(field).toHaveCount(0); // the field is not offered next to Publish

  // Keep editing: the field is back, Publish gone until NextUp answers again.
  await keep.click();
  await expect(field).toBeFocused();
  await expect(publish).toHaveCount(0);
  // Nothing written and the focus elsewhere: Publish is back. With words in the field it stays the field.
  await page.mouse.click(40, 400);
  await expect(publish).toBeVisible();
  await keep.click();
  await field.fill("One more thing");
  await page.mouse.click(40, 400);
  await expect(field).toHaveValue("One more thing");
  await expect(publish).toHaveCount(0);
  await field.fill("");
  await answerCoach(page, "Nothing to add.");
  await expect(publish).toBeVisible({ timeout: 30_000 });

  // The last look: who sees what only on asking; Back on the right goes back to the field.
  await publish.click();
  const look = page.getByRole("dialog", { name: "Last look before it goes out" });
  await expect(look).toBeVisible({ timeout: 30_000 });
  const posting = look.getByTestId("raise-posting");
  await expect(posting.getByText("Nobody learns who you are")).toBeHidden();
  await posting.getByText("Who sees what?").click();
  await expect(posting.getByText("Nobody learns who you are")).toBeVisible();
  await look.getByRole("button", { name: "Back", exact: true }).click();
  await expect(look).toBeHidden();
  await expect(field).toBeFocused();

  // Choose a desk: the window in the middle while NextUp works, then the desks; no dock under either.
  await answerCoach(page, "That is all.");
  await publish.click();
  await look.getByRole("button", { name: /Choose a desk/ }).click({ timeout: 30_000 });
  const finding = page.getByRole("dialog", { name: "Finding the right desk" });
  await expect(finding).toBeVisible();
  await expect(field).toHaveCount(0);
  await expect(publish).toHaveCount(0);
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/publish-finding.png` });
  await expect(page.getByRole("dialog", { name: "Where should it go?" })).toBeVisible({ timeout: 30_000 });
  await expect(finding).toBeHidden();
  await expect(field).toHaveCount(0);
});
