// The raise page, demo mode (no database: drafts in this browser, the offline coach). One line is
// evaluated and analysed; the chat shows the AI analysis and the rail of the topics still unclear
// (features/ideas/raise.ts topicsOf); the draft
// survives a reload; publishing asks who should get it and raises the case on their desk.
// docs/IDEAS.md.
import { aiMessages, answerCoach, answerRail, DEVELOP, DEVELOP_MORE, expect, holdNextReply, publishTo, showSidebar, START, test } from "../helpers";

test.beforeEach(async ({ page }) => {
  await page.goto("/acme/raise");
});

test("the page opens calm: side panel closed, no questions until something is written, the box in its gold ring", async ({ page }) => {
  const start = page.getByRole("textbox", { name: START });
  await expect(start).toBeVisible();
  await expect(page.getByRole("button", { name: "Show sidebar" })).toBeVisible();
  await expect(page.locator("[data-raise-root]")).toHaveAttribute("data-sb", "hidden");
  const questions = page.getByRole("group", { name: "Questions to answer" });
  await expect(questions).toHaveCount(0);
  await expect(page.locator("[class*='ring']").filter({ has: start })).toHaveCSS("background-image", /linear-gradient.*rgb\(240, 194, 58\)/);
  // Written: the questions appear in their own strip; the × hides them; one asked for lands as a block.
  await start.fill("Label printers on line 3 lose their settings");
  await expect(questions).toBeVisible();
  await questions.getByRole("button", { name: "What would it bring?" }).click();
  await expect(page.getByRole("textbox", { name: "Impact" })).toBeVisible();
  await expect(questions.getByRole("button", { name: "What would it bring?" })).toHaveCount(0);
  await questions.getByRole("button", { name: "Hide the questions" }).click();
  await expect(questions).toHaveCount(0);
});

test("one line is evaluated, analysed, and the rail shows what a decision still needs", async ({ page }) => {
  await page.getByRole("textbox", { name: START }).fill("A shared calendar for the endurance rig");
  await holdNextReply(page);
  await page.getByRole("button", { name: "Ask NextUp" }).click();
  await expect(page.getByRole("region", { name: "Evaluating" })).toBeVisible();

  // The analysis of the first answer: five dials.
  const close = page.getByRole("button", { name: "Close analysis" });
  const answer = page.getByRole("textbox", { name: "Answer, or add more detail…" });
  await expect(close.or(answer).first()).toBeVisible({ timeout: 30_000 });
  await showSidebar(page);
  if (!(await close.isVisible())) await page.getByRole("button", { name: "Analysis", exact: true }).click();
  for (const label of ["Value", "Feasibility", "Low cost", "Fit", "Low risk"]) await expect(page.getByText(label, { exact: true })).toBeVisible();
  await close.click();

  // The chat: the five dials on top, the coach's first answer folded in its one question, and the
  // rail of the unclear topics (2 to 20, MAX_TOPICS), the coach asking one of them now.
  await expect(aiMessages(page).first()).toContainText(/\S.{40,}/);
  await expect(page.getByRole("group", { name: "Scores" })).toHaveCount(1);
  await expect(page.getByRole("group", { name: "Still unclear" })).toHaveCount(1);
  const segs = page.locator("[data-rail-seg]");
  await expect.poll(() => segs.count()).toBeGreaterThanOrEqual(2);
  expect(await segs.count()).toBeLessThanOrEqual(20);
  await expect(page.locator('[data-rail-seg][aria-label$="asking now"]')).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Publish", exact: true })).toHaveCount(0); // points on the rail are still open: not drawn yet (DESIGN_RULES §9)
});

test("develop it, keep it as a draft, publish it", async ({ page }) => {
  const title = "Reserve the endurance rig one day a week for our own experiments";
  await page.getByRole("textbox", { name: START }).fill(title);
  await page.getByRole("button", { name: "Ask NextUp" }).click();
  const close = page.getByRole("button", { name: "Close analysis" });
  const answer = page.getByRole("textbox", { name: "Answer, or add more detail…" });
  await expect(close.or(answer).first()).toBeVisible({ timeout: 30_000 });
  if (await close.isVisible()) await close.click();
  await expect(aiMessages(page).first()).toBeVisible({ timeout: 30_000 });
  await answerCoach(page, DEVELOP);

  // The draft is kept: after a reload it is under Ideas, with the answer.
  await page.reload();
  // The raise page draws in the browser, a moment after "load"; a reload always starts with the sidebar hidden.
  // Without this wait showSidebar could find no button yet, pass, and leave the sidebar shut.
  await expect(page.getByRole("button", { name: "Show sidebar" })).toBeVisible();
  await showSidebar(page);
  await page.getByRole("button", { name: new RegExp("^" + title.slice(0, 30)) }).first().click();
  await expect(page.getByText(DEVELOP)).toBeVisible();

  await answerCoach(page, DEVELOP_MORE);
  await answerRail(page);
  await publishTo(page, "T. Vogel");
  await expect(page.getByText(/on T\. Vogel’s desk/)).toBeVisible();
  // The sidebar says it went out (a status, not a button); the page's one Publish is gone with it.
  await showSidebar(page);
  await expect(page.getByText("Published", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish", exact: true })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Add a follow-up" })).toBeVisible();
});
