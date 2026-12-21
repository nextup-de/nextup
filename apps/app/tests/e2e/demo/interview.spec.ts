// The interview script: the exact path we click through when we show NextUp to someone. If this
// fails, the interview would have too.
//
//   Employee     chats with the coach in the raise window: one line, the coach's first read, two
//                more messages, then raises it and opens the case.
//   Team leader  (a second window) finds it in the inbox and opens it.
//   Manager      ends on the Dashboard.
//
// It runs twice: here in the demo suite (`npm run e2e`, no database, the built-in acme), and as
// the live check against a stack that is already up (`npm run e2e:live`, playwright.live.config.ts),
// where the company has a database and the demo login. Everything else is the same clicks.
import type { Page } from "@playwright/test";
import { aiMessages, answerCoach, answerRail, expect, holdNextReply, publishTo, showSidebar, START, test, yourMove, openIdeaDetails, openHistory } from "../helpers";

const TITLE = "A shared setup cart for line 3, so a changeover never waits for tools";
const SHOWN = "A shared setup cart for line 3"; // the title NextUp makes of it: cut at a natural break (features/ideas/coach.ts finishTitle)
// The two answers to the coach. Together they lift the one-liner over the publish line (docs/IDEAS.md).
const MORE = [
  "It serves the changeover goal: every changeover on line 3 loses about 20 minutes looking for tools, on all three shifts.",
  "First step: a one-week pilot with one cart on line 3, built from what maintenance already has. No spend needed.",
];

const dev = (page: Page) => page.getByRole("button", { name: "Dev", exact: true });
const controls = (page: Page) => page.getByRole("dialog", { name: "Demo controls" });

/** Open a page of the company. A stack with a database asks who you are first: the demo button answers. */
async function open(page: Page, url: string) {
  await page.goto(url);
  const demoLogin = page.getByRole("button", { name: /^Open the demo as / });
  await expect(dev(page).or(demoLogin).first(), "needs a demo-stage company: the Dev panel, or the demo button on its login").toBeVisible();
  if (await demoLogin.isVisible()) await demoLogin.click();
  await expect(dev(page)).toBeVisible();
  // Demo data is off on a demo-stage stack until someone switches it, for this tab: the script shows it on.
  await dev(page).click();
  const demoData = controls(page).getByRole("button", { name: "Demo data" });
  if ((await demoData.getAttribute("aria-pressed")) !== "true") await demoData.click();
  await expect(demoData).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
}

/** Dev panel -> "Viewing as". Switching person also sends you to that person's home page. */
async function viewAs(page: Page, persona: "Team leader" | "Manager") {
  await dev(page).click();
  await controls(page).getByRole("button", { name: persona, exact: true }).click();
  await page.keyboard.press("Escape");
}

/** How many cases the Dev panel counts on top of the seed ("Delete added cases · 2"). */
async function addedCases(page: Page): Promise<number> {
  await dev(page).click();
  const label = await controls(page).getByRole("button", { name: /^Delete added cases/ }).innerText();
  await page.keyboard.press("Escape");
  return Number(/· (\d+)/.exec(label)?.[1] ?? 0);
}

test("the interview script: employee raises, team leader finds it, manager sees the overview", async ({ page, context, baseURL }, info) => {
  // Live: the address given to the live config, which may be a host (single-company stack) or end in /acme.
  const home = info.config.metadata.live ? (baseURL ?? "").replace(/\/+$/, "") : "/acme";
  const box = page.getByRole("textbox", { name: START });
  let addedBefore = 0;

  await test.step("employee: the raise window opens", async () => {
    await open(page, home + "/raise");
    await expect(page).toHaveURL(/\/raise$/);
    await expect(box).toBeVisible();
    addedBefore = await addedCases(page);
  });

  await test.step("employee: one line, NextUp evaluates it, and the coach answers", async () => {
    await box.fill(TITLE);
    await holdNextReply(page);
    await page.getByRole("button", { name: "Ask NextUp" }).click();
    await expect(page.getByRole("region", { name: "Evaluating" })).toBeVisible();
    // The first answer may open the analysis (five dials); the chat is where the script goes on.
    const close = page.getByRole("button", { name: "Close analysis" });
    const answer = page.getByRole("textbox", { name: "Answer, or add more detail…" });
    await expect(close.or(answer).first()).toBeVisible({ timeout: 30_000 });
    if (await close.isVisible()) {
      for (const label of ["Value", "Feasibility", "Low cost", "Fit", "Low risk"]) await expect(page.getByText(label, { exact: true })).toBeVisible();
      await close.click();
    }
    await expect(aiMessages(page).first()).toContainText(/\S.{40,}/, { timeout: 30_000 });
    // Publishing waits until the rail is done; the coach keeps asking what is unclear.
    await showSidebar(page);
    await expect(page.getByRole("button", { name: "Publish", exact: true })).toHaveCount(0); // drawn only once it can be pressed (DESIGN_RULES §9)
  });

  await test.step("employee: keeps writing, twice, and each time the coach answers", async () => {
    for (const text of MORE) {
      await answerCoach(page, text);
      await expect(aiMessages(page).last()).toContainText(/\S.{40,}/);
    }
  });

  await test.step("employee: publishes it to T. Vogel, and it lands on his desk", async () => {
    await answerRail(page);
    await publishTo(page, "T. Vogel");
    await expect(page.getByText(/on T\. Vogel’s desk/)).toBeVisible();
    await page.getByRole("link", { name: "Open the case" }).click();
  });

  await test.step("employee: sees the details of the case", async () => {
    await expect(page).toHaveURL(/\/idea\?id=c_\w+$/); // the idea's one page (16 Nov 2026)
    const main = page.getByRole("main");
    await expect(main).toContainText(SHOWN);
    // The idea card (one idea page, 16 Nov 2026): the answer's two halves as label and text, the desk and the promise.
    await expect(main).toContainText("It serves the changeover goal");
    await expect(main).toContainText(MORE[0].split(": ")[1]);
    // The card's head names the desk and the promise; the full answer-by panel waits under Details (DESIGN_RULES §9, Kevin 7 Dec 2026).
    await expect(main.getByTestId("idea-steps").or(main.getByText("On the desk of")).first()).toBeVisible();
    await openIdeaDetails(page);
    await expect(main.getByTestId("case-answer-by")).toBeVisible();
    await expect(main.getByTestId("case-holder")).toContainText("T. Vogel");
    // The History card (Paper, 1 Dec 2026): the latest line, the rest behind "All n".
    await openHistory(page);
    await expect(main.getByTestId("idea-history").getByRole("listitem").filter({ hasText: "raised this" })).toBeVisible();
  });

  // The second window. Same browser, so it is the same session (or, without a database, the same log).
  const leader = await context.newPage();

  await test.step("team leader: a second window, and the raise is in the inbox", async () => {
    await open(leader, home + "/raise");
    await viewAs(leader, "Team leader");
    await expect(leader).toHaveURL(/\/inbox$/);
    await expect(leader.getByRole("heading", { name: "Inbox", level: 1 })).toBeVisible();
    // A live company can already hold this title: an earlier attempt, or a run that overlapped this one.
    // The inbox lists the most urgent first and equal rows oldest first, so the last row is this run's.
    const row = leader.getByTestId("section-card").filter({ has: leader.getByRole("heading", { name: "Decide", exact: true }) }).getByRole("button", { name: new RegExp("^" + SHOWN) }).last();
    await expect(row).toBeVisible();
    await row.click();
  });

  await test.step("team leader: sees the details of the case and what he can do with it", async () => {
    const detail = leader.getByRole("article");
    await expect(detail.getByRole("heading", { name: SHOWN, level: 1 })).toBeVisible();
    await expect(detail).toContainText(MORE[0]);
    await expect(detail).toContainText("5 d left");
    // What the AI found is the AI tab beside the idea (DESIGN_RULES §9, Kevin's exception of 1 Dec 2026).
    await expect(leader.getByRole("tab", { name: /AI/ })).toBeVisible();
    const decision = leader.getByRole("region", { name: "Your move" });
    for (const name of ["Set up project", "Reject"]) await expect(decision.getByRole("button", { name })).toBeVisible();
    await expect(await yourMove(leader, "Send back")).toBeVisible(); // in view or under More
  });

  await test.step("manager: the Dashboard", async () => {
    await viewAs(leader, "Manager");
    await expect(leader).toHaveURL(/\/dashboard$/);
    const main = leader.getByRole("main");
    await expect(main.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
    // The charts wait behind their lines (DESIGN_RULES §9): Trend and Answers open on a click.
    for (const fold of ["trend", "answers"]) await main.locator(`[data-name="${fold}"] > summary`).click();
    for (const name of ["Open cases per stage", "Cases per month", "How cases were answered"]) await expect(main.getByRole("heading", { name, level: 3 })).toBeVisible();
    // No unit or role card here: the demo's cases name no unit, and a breakdown of zeros is left out
    // (features/metrics/breakdown-view.ts, tests/unit/features/metrics/breakdown-view.test.ts).
    await expect(main.getByRole("button", { name: /^Idea to decision/ })).toBeVisible();
  });

  await test.step("leave the company as it was found", async () => {
    // "Delete added cases" drops every case on top of the seed, for everyone. Only safe when this
    // run's case is the only one - otherwise somebody prepared something here, and it stays.
    if (addedBefore > 0) {
      info.annotations.push({ type: "left behind", description: `"${SHOWN}" - ${addedBefore} other added case(s) were already here, so nothing was deleted` });
      return;
    }
    await dev(leader).click();
    await controls(leader).getByRole("button", { name: "Delete added cases · 1" }).click();
    await expect(leader.getByText(/^Deleted 1 case you added/)).toBeVisible();
  });
});
