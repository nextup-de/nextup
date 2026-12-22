// Two people on one company: what one does shows on the other's open page within about eight seconds, without a reload,
// and an open page that nothing changed for is not loaded again and again (useAccessAndRefresh.ts, pollForChanges.ts).
import type { Browser, Page } from "@playwright/test";
import { expect, passSecondFactor, test } from "../helpers";
import { getDb } from "../../../src/lib/db/client";
import { appendEventRow } from "../../../src/lib/db/events";
import { rebuildProjections } from "../../../src/lib/db/projections/case-view";
import { createTestCompany, deleteTestCompany, emailOf } from "./company-fixture";

const STAMP = Date.now().toString(36);
const SLUG = `live-${STAMP}`;
test.skip(!process.env.DATABASE_URL, "needs DATABASE_URL (.env.local)");

const ANN = "Ann Alderway", BEN = "Ben Brookfield";
const TITLE = "Pallets block the fire door on line 2";
let codes = new Map<string, string>(), companyId = "", ann = "";

async function signIn(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto(`/${SLUG}/login`);
  await page.locator("#code:visible").fill(codes.get(name) ?? "");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await passSecondFactor(page, `${SLUG}|${name}`);
  await expect(page).not.toHaveURL(/\/login/);
  return page;
}

test.beforeAll(async () => {
  codes = await createTestCompany({
    slug: SLUG, name: `Live ${STAMP}`, template: "empty", stage: "sandbox",
    people: [ANN, BEN].map((name) => ({ name, role: "manager" as const, dept: "QA", email: emailOf(name, SLUG) })),
  });
  const db = getDb();
  companyId = (await db.company.findUniqueOrThrow({ where: { slug: SLUG }, select: { id: true } })).id;
  ann = (await db.user.findFirstOrThrow({ where: { companyId, name: ANN }, select: { id: true } })).id;
  await rebuildProjections(companyId);
});
test.afterAll(() => deleteTestCompany(SLUG));

/** Ann raises something the leads may read, as her own browser's action would write it. */
const raise = (id: string, title: string) => appendEventRow(companyId, {
  id: `${id}-raised`, day: 0, type: "case.raised", actor: ANN, targetId: id,
  payload: { title, body: "Moved every morning, back by noon.", routeId: null, assignee: "Triage desk", fromDept: "QA", kind: "problem" },
}, { actorUserId: ann });

test("another person's idea shows on an open page within the poll, and a quiet page is left alone", async ({ browser }) => {
  await raise(`${SLUG}-first`, "The first one, there from the start");
  const page = await signIn(browser, BEN);
  await page.goto(`/${SLUG}/feed`);
  await expect(page.getByText("The first one, there from the start").filter({ visible: true }).first()).toBeVisible();

  // A refresh asks for the page's own address again (with ?_rsc); the poll only for the mark.
  const seen = { polls: 0, refreshes: 0 };
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.pathname === `/api/${SLUG}/changes`) seen.polls++;
    if (url.pathname === `/${SLUG}/feed` && url.searchParams.has("_rsc")) seen.refreshes++;
  });
  await expect.poll(() => seen.polls, { timeout: 30_000 }).toBeGreaterThanOrEqual(2);
  expect(seen.refreshes).toBe(0);

  await raise(`${SLUG}-second`, TITLE);
  // The poll's eight seconds, and what the page needs to load.
  await expect(page.getByText(TITLE).filter({ visible: true }).first()).toBeVisible({ timeout: 11_000 });
  expect(seen.refreshes).toBe(1);
});
