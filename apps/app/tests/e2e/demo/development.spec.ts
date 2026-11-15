// Acceptance for the Development tool with GitHub (plan DEV), in demo mode: the manager (the lead's rights) adds Development to the Steps page,
// links a repository from its own section, reads the pull requests with their steps, opens a pull request and its step, makes a step from the
// security finding, then builds a dedicated Development page. The demo's facts live in the browser (D8); nothing leaves it.
// The flag-off case cannot be switched in the demo: tests/unit/dev/picker-head.test.tsx holds "no Development in the picker with github off".
import type { Page } from "@playwright/test";
import { expect, test } from "../helpers";

const REPO = "https://github.com/nextup/line-alerts";

async function viewAs(page: Page, persona: "Employee" | "Team leader" | "Manager") {
  await page.getByRole("button", { name: "Dev" }).click();
  await page.getByRole("dialog", { name: "Demo controls" }).getByRole("button", { name: persona, exact: true }).click();
  await page.keyboard.press("Escape");
}

test("DEV acceptance: a lead links a repository and reads the pull requests of their steps", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });

  await page.goto("/acme");
  await viewAs(page, "Manager");
  await page.goto("/acme/projects/pj2?page=steps");
  const tool = page.locator('main section[data-collapsed][aria-label="Development"]');
  const numbers = tool.getByRole("list").filter({ hasText: "Open pull requests" });
  const number = (label: string) => numbers.getByRole("listitem").filter({ hasText: label });
  const connect = page.getByRole("dialog", { name: "Connect a tool" });

  await test.step("+ Add tool lists Development; the Steps page gets the tool with no repository linked", async () => {
    await page.getByRole("button", { name: "+ Add tool", exact: true }).click();
    const menu = page.getByRole("dialog", { name: "Add tool" });
    await expect(menu.getByRole("button", { name: /^Development/ })).toBeVisible();
    await menu.getByRole("button", { name: /^Development/ }).click();
    await expect(menu).toHaveCount(0);
    await expect(tool).toBeVisible();
    await expect(tool.getByRole("heading", { name: "No repository linked yet" })).toBeVisible();
    await expect(tool.getByRole("button", { name: "+ Connect a tool" })).toBeVisible();
  });

  await test.step("+ Connect a tool lists GitHub and nothing else; the repository address links it", async () => {
    await tool.getByRole("button", { name: "+ Connect a tool" }).click();
    await expect(connect).toBeVisible();
    await expect(connect.getByRole("listitem")).toHaveCount(1);
    await expect(connect.getByRole("listitem")).toContainText("GitHub");
    await expect(connect.getByText(/GitLab|Bitbucket|Snyk/)).toHaveCount(0);
    await expect(connect.getByText("NextUp only reads pull requests, deployments and findings.")).toBeVisible();
    await connect.getByRole("textbox", { name: "Repository address" }).fill(REPO);
    await connect.getByRole("button", { name: "Link", exact: true }).click();
    await expect(connect).toHaveCount(0);
  });

  await test.step("the four numbers show: 3 open pull requests, a time to merge, deploys this month, 1 security issue", async () => {
    await expect(tool.getByText("nextup/line-alerts")).toBeVisible();
    await expect(number("Open pull requests")).toContainText("3");
    await expect(number("Time to merge")).toContainText(/\d/);
    await expect(number("Deploys this month")).toContainText(/\d/);
    await expect(number("Security issues")).toContainText("1");
  });

  let stepKey = "";
  await test.step("pull request #42 shows the key of the step it belongs to", async () => {
    const row = tool.getByRole("listitem").filter({ hasText: "#42" });
    await expect(row).toBeVisible();
    const title = (await row.locator("button").first().innerText());
    stepKey = /(\S+)\s+Trigger alert/.exec(title)?.[1] ?? "";
    expect(stepKey).not.toBe("");
    await expect(row.getByRole("button", { name: stepKey, exact: true })).toBeVisible();
  });

  await test.step("the panel shows state, branch, checks and reviewers; Open step opens the step; Esc closes", async () => {
    await tool.getByRole("button", { name: /Trigger alert from MES stop event/ }).click();
    const panel = page.getByRole("dialog", { name: "Pull request #42" });
    await expect(panel).toBeVisible();
    await expect(panel.getByText("In review")).toBeVisible();
    await expect(panel.getByText(/mes-trigger → main/)).toBeVisible();
    await expect(panel.getByText("Build")).toBeVisible();
    await expect(panel.getByText("Tests")).toBeVisible();
    await expect(panel.getByText("L. Brandt")).toBeVisible();
    await expect(panel.getByText("Approved", { exact: true })).toBeVisible();
    await expect(panel.getByText("1 approvals seen")).toBeVisible();
    await panel.getByRole("button", { name: "Open step" }).click();
    await expect(panel).toHaveCount(0);
    // The Development tool opens the step from its own state: one dialog, although List and Development both show steps.
    await expect(page.getByRole("dialog", { name: "Two-week trial with the Ulm technicians" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Two-week trial with the Ulm technicians" })).toHaveCount(0);
  });

  await test.step("Make it a step on the security finding opens the create dialog with its text; the new step is on the board", async () => {
    const text = "Outdated HTTP library in the SMS client. Fix is in version 2.4.";
    await tool.getByRole("button", { name: /Make it a step/ }).click();
    const dialog = page.getByRole("dialog", { name: "New step" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("textbox", { name: "What needs doing?" })).toHaveValue(text);
    await dialog.getByRole("button", { name: "Add step", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Board" }).getByText(text)).toBeVisible();
  });

  await test.step("by keyboard: a pull request row opens with Enter, the panel closes with Enter on ×, Esc closes the dialog", async () => {
    await tool.getByRole("button", { name: /Per-line alert thresholds/ }).focus();
    await page.keyboard.press("Enter");
    const panel = page.getByRole("dialog", { name: "Pull request #40" });
    await expect(panel).toBeVisible();
    await expect(panel.getByText("Checks fail")).toBeVisible();
    await expect(panel.getByRole("button", { name: "×" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(panel).toHaveCount(0);
    await tool.getByRole("button", { name: "+ Connect a tool" }).focus();
    await page.keyboard.press("Enter");
    await expect(connect).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(connect).toHaveCount(0);
  });

  await test.step("a dedicated Development page has the GitHub header with the repository and Open in GitHub", async () => {
    const reveal = page.getByRole("button", { name: "Show sidebar" });
    if (await reveal.isVisible()) await reveal.click();
    const pages = page.getByRole("navigation", { name: "Project pages" });
    await pages.getByRole("button", { name: /Add page/ }).click();
    const wizard = page.getByRole("dialog", { name: "New page" });
    await wizard.locator("button[aria-pressed]").filter({ has: page.locator("strong", { hasText: /^Development$/ }) }).click();
    await wizard.getByRole("button", { name: /Next: name it/ }).click();
    await wizard.getByRole("textbox", { name: "Page name" }).fill("Code");
    await wizard.getByRole("button", { name: "Create page" }).click();
    await expect(wizard).toHaveCount(0);
    const head = page.getByTestId("page-head");
    await expect(head.getByRole("heading", { level: 1, name: "Code" })).toBeVisible();
    await expect(head.getByText("GitHub", { exact: true })).toBeVisible();
    await expect(head.getByText("line-alerts")).toBeVisible();
    await expect(head.getByRole("link", { name: /Open in GitHub/ })).toHaveAttribute("href", REPO);
    await expect(head.getByRole("button", { name: "+ Connect a tool" })).toBeVisible();
  });

  expect(errors).toEqual([]);
});
