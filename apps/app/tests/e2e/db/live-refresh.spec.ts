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

/** Every later load of a page of the app by its own address, and the polls. */
function watch(page: Page): { polls: number; loads: string[] } {
  const seen = { polls: 0, loads: [] as string[] };
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.pathname === `/api/${SLUG}/changes`) seen.polls++;
    if (r.method() === "GET" && url.searchParams.has("_rsc") && r.headers()["next-router-prefetch"] === undefined) seen.loads.push(url.pathname);
  });
  return seen;
}
/** Opens the talk everybody has on the first idea, on its own page. */
async function openTalk(page: Page): Promise<void> {
  await page.goto(`/${SLUG}/idea?id=${SLUG}-first&page=chats`);
  await page.getByRole("button", { name: "Switch chat" }).click();
  await page.getByRole("dialog", { name: "Chats" }).getByRole("button", { name: /^From the feed/ }).click();
}
/** Writes a comment on the open idea; the text of the server's answer. */
async function comment(page: Page, text: string): Promise<string> {
  const answer = page.waitForResponse((r) => r.request().method() === "POST" && r.request().headers()["next-action"] !== undefined && (r.request().postData() ?? "").includes(text));
  await page.getByLabel("Add a comment", { exact: true }).fill(text);
  await page.getByRole("button", { name: "Post", exact: true }).click();
  return (await answer).text();
}

test("one's own write brings only what is new, and the page is not loaded again for it", async ({ browser }) => {
  await raise(`${SLUG}-other`, "Nothing to do with it");
  const page = await signIn(browser, BEN);
  await openTalk(page);
  const seen = watch(page);
  for (const text of ["Seen it myself on Monday.", "And again today."]) {
    const answer = await comment(page, text);
    await expect(page.getByText(text).filter({ visible: true }).first()).toBeVisible();
    expect(answer).toContain(text);
    expect(answer).not.toContain("Nothing to do with it"); // no other idea, so not the whole log
  }
  // The tab stands at the mark of its own writes, so the poll finds nothing new.
  const before = seen.polls;
  await expect.poll(() => seen.polls, { timeout: 30_000 }).toBeGreaterThanOrEqual(before + 2);
  expect(seen.loads).toEqual([]);

  await openTalk(page);
  for (const text of ["Seen it myself on Monday.", "And again today."]) await expect(page.getByText(text).filter({ visible: true }).first()).toBeVisible();
});

test("a page with data of its own is read again when one goes back to it after a write", async ({ browser }) => {
  const page = await signIn(browser, BEN);
  await page.goto(`/${SLUG}/decisions`);
  await page.locator(`a[href="/${SLUG}/feed"]`).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/feed$/);
  await page.getByText("The first one, there from the start").filter({ visible: true }).first().click();
  await comment(page, "One more, then back.");
  await expect(page.getByText("One more, then back.").filter({ visible: true }).first()).toBeVisible();
  const seen = watch(page);
  while (!page.url().endsWith("/decisions")) await page.goBack();
  await expect.poll(() => seen.loads).toContain(`/${SLUG}/decisions`);
});

test("a quiet page is not loaded however long it is open, a changed setting still arrives within the minute, and a hidden tab asks nothing", async ({ browser }) => {
  // The notices of what the tests before wrote are news too: they have to be there before the page is opened.
  const newest = (await getDb().caseEvent.aggregate({ where: { companyId }, _max: { seq: true } }))._max.seq;
  const told = async () => (await getDb().notifyCursor.findUnique({ where: { companyId }, select: { seq: true } }))?.seq;
  await expect.poll(told, { timeout: 60_000 }).toBe(newest);
  const page = await signIn(browser, BEN);
  await page.clock.install();
  await page.goto(`/${SLUG}/feed`);
  await expect(page.getByText("The first one, there from the start").filter({ visible: true }).first()).toBeVisible();
  const seen = watch(page);
  // The tab's clock runs ahead, a poll at a time, with time for each answer: a tick that finds the last question open asks nothing.
  const pass = async (seconds: number) => { for (let s = 0; s < seconds; s += 8) { await page.clock.runFor(8_000); await page.waitForTimeout(300); } };
  await pass(200);
  expect(seen.polls).toBeGreaterThan(15);
  expect(seen.loads).toEqual([]);

  await getDb().company.update({ where: { id: companyId }, data: { name: `Renamed ${STAMP}` } });
  await page.waitForTimeout(3_500); // what the server keeps of the company, at most (COMPANY_CACHE_MS)
  await pass(72);
  await expect.poll(() => seen.loads).toEqual([`/${SLUG}/feed`]);

  const show = (state: "hidden" | "visible") => page.evaluate((s) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => s });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
  await show("hidden");
  const before = seen.polls;
  await page.clock.runFor(600_000);
  expect(seen.polls).toBe(before);
  await show("visible");
  await expect.poll(() => seen.polls).toBeGreaterThan(before);
});
