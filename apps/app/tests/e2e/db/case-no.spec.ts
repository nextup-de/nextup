// NOR acceptance (plan NOR, NOR-Z1): a no has a category, a reason and a date; a not-now comes back on its day; the raiser asks for a second
// look that the deputy answers; a third pass goes to the seat above; a check-in left late reaches the deputy and then the seat above. On a real
// company (sandbox stage, empty template) with the AI, Teams, Jira and Microsoft 365 off (D4).
//
// The story, in one test:
//  1. the desk's No sheet refuses what is not a reasoned no (no category, a short reason, a not-now without a date), then sends a not-now with a
//     date; the raiser is told; on that date the clock reopens the case on the desk with a new answer date, once however often it runs, and tells
//     the desk and the raiser;
//  2. passes: the desk passes to the deputy, the deputy sends it Not mine, and the third pass can only be Send up, to the seat above; a form
//     opened before the second pass is refused by the server when it is sent as an ordinary pass;
//  3. a discussion whose check-in is left escalation_days late is handled like a late answer: the deputy, then the seat above;
//  4. the raiser asks for a second look at a no; the one who said no cannot answer it, not even holding the deputy's role since; the deputy
//     reopens the case; the desk decides again the same day with a not-now, which also comes back on its date, once;
//  5. a sandbox sends no mail: every outside row is skipped, to the right person with the right text, and the in-app copy is sent.
//
// Set up in the database where the UI is not the point: the org, the raised ideas, the discussion that is already late and the planner and clock
// passes. The clock is moved by running it with a later `now`, as tests/db/case-no-clock.test.ts does. Own company, made straight in the database and
// deleted at the end, like project-draft.spec.ts and loop.spec.ts.
import type { Browser, Page } from "@playwright/test";
import { expect, passSecondFactor, test, yourMove } from "../helpers";
import { getDb } from "../../../src/lib/db/client";
import { appendEventRow } from "../../../src/lib/db/events";
import { addRole, addSeat, addUnit, saveRoute } from "../../../src/lib/db/org-edit";
import { dispatchOnce } from "../../../src/server/notify/dispatch";
import { runClockOnce } from "../../../src/server/scheduler/clock";
import { createTestCompany, deleteTestCompany, emailOf } from "./company-fixture";

const STAMP = Date.now().toString(36);
const SLUG = `nor-${STAMP}`;
test.skip(!process.env.DATABASE_URL, "needs DATABASE_URL (.env.local)");
// A click that waits for ever would hold the test until its timeout; none of these should wait longer than this.
test.use({ actionTimeout: 20_000 });

const RAISER = "Rosa Raiserwood"; // member: raised every idea
const DESK = "Quentin Qualityfield"; // leader on the Quality lead seat: the route's owner, says no
const DEPUTY = "Lena Linefield"; // leader on the Line lead seat: the route's deputy, answers a second look
const ABOVE = "Paula Plantbridge"; // leader (no manager) on the Plant manager seat: above both desks
const UNIT = "QA";
const OWNER_ROLE = "Quality lead";
const DEPUTY_ROLE = "Line lead";
const ABOVE_ROLE = "Plant manager";

const REASON_NOT_NOW = "The line is full until the autumn shutdown, so a new changeover plan has to wait for it";
const REASON_NO_FIT = "It does not serve a goal of this year and it would break the gauge standard on the line";
const REASON_SECOND = "The raiser added the supplier quote and the standard does allow the gauge in this setup";
const REASON_AGAIN = "Not before the new plan year starts, because the budget for it is gone and has to be asked for again";
const APPEAL = "The quote came in below the budget and the standard allows it, so please look at it again";
const WHY_PASS = "The setters on line 3 own this changeover, not the quality desk";
const WHY_BACK = "It is not a line question either: nobody here runs the gauge";
const WHY_UP = "It needs a decision above both desks, they disagree on the owner";

const codes = new Map<string, string>();
let companyId = "";
let routeKey = "r-nor";
let n = 0;
const id: Record<"raiser" | "desk" | "deputy" | "above", string> = { raiser: "", desk: "", deputy: "", above: "" };
const seat: Record<"desk" | "deputy" | "above", string> = { desk: "", deputy: "", above: "" };
let deputyRoleId = "";

async function signIn(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto(`/${SLUG}/login`);
  await page.locator("#code:visible").fill(codes.get(name) ?? "");
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await passSecondFactor(page, `${SLUG}|${name}`);
  await expect(page).not.toHaveURL(/\/login/);
  return page;
}

const db = () => getDb();
const userId = async (name: string) => (await db().user.findFirstOrThrow({ where: { companyId, name }, select: { id: true } })).id;
const eventsOf = (type: string, targetId: string) => db().caseEvent.findMany({ where: { companyId, type, targetId }, orderBy: { seq: "asc" } });
const noticesOf = (userIdOf: string, template: string, channel?: string) =>
  db().outboxMessage.findMany({ where: { companyId, recipientUserId: userIdOf, template, ...(channel ? { channel } : {}) }, orderBy: { createdAt: "asc" } });

/** Append an event the way the app would store it, `back` calendar days ago (the day it carries follows). */
async function append(type: string, actor: string, actorUserId: string, targetId: string, payload: Record<string, unknown>, back = 0, now?: Date) {
  const r = await appendEventRow(
    companyId,
    { id: `${SLUG}-e${n++}`, day: 0, type, actor, targetId, payload } as never,
    { actorUserId, now: now ?? new Date(Date.now() - back * 86_400_000) },
  );
  if (!r.ok) throw new Error(r.error);
}

/** An idea of the raiser, open to everyone, sent to the desk's route. */
const raise = (caseId: string, title: string, back = 0) =>
  append("case.raised", RAISER, id.raiser, caseId, { kind: "idea", title, body: "The setters wait for the crane at every changeover.", assignee: DESK, fromDept: UNIT, routeId: routeKey, visibility: "everyone" }, back);

/** The planner and the clock until `rows` finds something: the app's own loops may hold a lease for a moment. */
async function settle<T>(rows: () => Promise<T[]>, message: string, now?: Date): Promise<T[]> {
  let found: T[] = [];
  await expect.poll(async () => {
    await runClockOnce(now);
    await dispatchOnce();
    found = await rows();
    return found.length;
  }, { message, timeout: 45_000, intervals: [500, 1_000, 2_000] }).toBeGreaterThan(0);
  return found;
}

/** The next working days from tomorrow on, as the date input takes them (Monday to Friday; the sheet says when a day is no day for the company). */
function nextDays(count: number): string[] {
  const out: string[] = [];
  for (let k = 1; out.length < count; k++) {
    const d = new Date(Date.now() + k * 86_400_000);
    if (d.getDay() !== 0 && d.getDay() !== 6) out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/** Opens a case from the desk's inbox and starts the No sheet. */
async function openNoSheet(page: Page, title: string) {
  await page.goto(`/${SLUG}/inbox`);
  await page.getByRole("main").getByText(title).first().click();
  await page.getByRole("button", { name: "Reject" }).click();
}

/**
 * Fills the No sheet that is open: the category, the reason and, where it needs one, a date. Tries the next working days until the sheet accepts one.
 * Returns the date it sent for, when there was one.
 */
async function sendNo(page: Page, category: RegExp, reason: string, withDate: boolean): Promise<string | null> {
  await page.getByRole("button", { name: category }).first().click();
  await page.getByLabel(/Your reason, which/).fill(reason);
  await page.getByLabel(/What would make it a yes/).fill("A cheaper way to do it");
  let sent: string | null = null;
  if (withDate) {
    for (const date of nextDays(8)) {
      await page.locator("#no-revisit").fill(date);
      if (await page.getByRole("button", { name: "Send the no" }).isVisible()) { sent = date; break; }
    }
    expect(sent, "a working day the sheet accepts").not.toBeNull();
  }
  await page.getByRole("button", { name: "Send the no" }).click();
  return sent;
}

test.describe("NOR acceptance: a no has a reason, a date and a second look", () => {
  test.beforeAll(async () => {
    const made = await createTestCompany({
      slug: SLUG, name: `NOR ${STAMP}`, template: "empty", stage: "sandbox",
      people: [
        { name: RAISER, role: "member", dept: UNIT, email: emailOf(RAISER, SLUG) },
        { name: DESK, role: "leader", dept: UNIT, email: emailOf(DESK, SLUG) },
        { name: DEPUTY, role: "leader", dept: UNIT, email: emailOf(DEPUTY, SLUG) },
        { name: ABOVE, role: "leader", dept: UNIT, email: emailOf(ABOVE, SLUG) },
      ],
    });
    for (const [name, code] of made) codes.set(name, code);
    companyId = (await db().company.findUniqueOrThrow({ where: { slug: SLUG }, select: { id: true } })).id;
    id.raiser = await userId(RAISER);
    id.desk = await userId(DESK);
    id.deputy = await userId(DEPUTY);
    id.above = await userId(ABOVE);

    // The structure: the Quality lead (the route's owner) and the Line lead (its deputy) report to the Plant manager, a leader, not a manager.
    const unit = await addUnit(companyId, "nor-z1", { key: UNIT, name: UNIT, kind: "dept", headcount: 0, parentId: null });
    const role = (title: string, reportsToId: string | null) => addRole(companyId, "nor-z1", { orgUnitId: unit, title, reportsToId, decides: [], spendLimitEur: null });
    const aboveRole = await role(ABOVE_ROLE, null);
    const ownerRole = await role(OWNER_ROLE, aboveRole);
    const lineRole = await role(DEPUTY_ROLE, aboveRole);
    deputyRoleId = lineRole;
    seat.above = await addSeat(companyId, aboveRole, ABOVE, id.above);
    seat.desk = await addSeat(companyId, ownerRole, DESK, id.desk);
    seat.deputy = await addSeat(companyId, lineRole, DEPUTY, id.deputy);
    routeKey = "r-nor";
    await saveRoute(companyId, "nor-z1", { key: routeKey, type: "Changeover", keywords: ["changeover", "crane"], ownerRoleId: ownerRole, deputyRoleId: lineRole, buddyRoleId: null, wait: "3 d" });

    // D4: nothing that calls out is on, and every notice of the loop and the reminders goes by mail (skipped on a sandbox).
    await db().companyConfig.update({ where: { companyId }, data: { notifications: true, noticeChannels: { loop: "mail", reminders: "mail" } } });
    const config = await db().companyConfig.findUniqueOrThrow({ where: { companyId } });
    expect(config.aiRouting, "AI routing").toBe(false);
    expect(config.assistant, "the raise assistant").toBe(false);
    expect(config.n8n, "n8n").toBe(false);
    expect(await db().integration.count({ where: { companyId, on: true } }), "integrations switched on (Teams, Jira)").toBe(0);
    expect(await db().connection.count({ where: { companyId } }), "Microsoft 365 connections").toBe(0);
    expect(await db().company.count({ where: { id: companyId, stage: "sandbox" } })).toBe(1);

    // The planner starts at the newest event the first time it sees a company: one pass now, events after it.
    await dispatchOnce();
  });

  test.afterAll(async () => {
    if (process.env.NOR_KEEP) return;
    await deleteTestCompany(SLUG);
  });

  test("NOR acceptance: a no has a reason, a date and a second look", async ({ browser }) => {
    test.setTimeout(480_000);
    const notNow = `${SLUG}-case-notnow`;
    let revisitDate = "";

    // ── a no needs a category, a reason and, for not now, a date ───────────────────────────────────────────────────
    await raise(notNow, "Changeover on line 3 takes too long and the setters wait for the crane");
    await test.step("the No sheet refuses a no without a category, with a short reason, and a not-now without a date", async () => {
      const page = await signIn(browser, DESK);
      await openNoSheet(page, "Changeover on line 3 takes too long");
      const sheet = page.getByRole("button", { name: "Pick a reason" });
      await expect(sheet).toBeVisible(); // nothing picked: the button says what is missing
      await expect(sheet).toBeDisabled();
      await page.getByRole("button", { name: /^Not now/ }).first().click();
      await page.getByLabel(/Your reason, which/).fill("Too early.");
      await expect(page.getByRole("button", { name: /Write the reason \(\d+ characters\)/ })).toBeDisabled();
      await page.getByLabel(/Your reason, which/).fill(REASON_NOT_NOW);
      await page.getByLabel(/What would make it a yes/).fill("A cheaper way to do it");
      await expect(page.getByRole("button", { name: "Pick the date it comes back" })).toBeDisabled(); // not now needs its date
      expect(await eventsOf("case.decided", notNow), "nothing was written for a refused no").toHaveLength(0);

      await page.locator("#no-revisit").fill("");
      for (const date of nextDays(8)) {
        await page.locator("#no-revisit").fill(date);
        if (await page.getByRole("button", { name: "Send the no" }).isVisible()) { revisitDate = date; break; }
      }
      expect(revisitDate, "a working day the sheet accepts").not.toBe("");
      await page.getByRole("button", { name: "Send the no" }).click();
      await expect.poll(async () => (await eventsOf("case.decided", notNow)).length).toBe(1);
      const no = (await eventsOf("case.decided", notNow))[0];
      expect(no).toMatchObject({ actorUserId: id.desk, payload: { answer: "no", category: "not-now", reason: REASON_NOT_NOW } });
      expect(typeof (no.payload as { revisitDay?: number }).revisitDay).toBe("number");
      await page.context().close();
    });

    await test.step("the raiser has an outside row (skipped on a sandbox) with the reason and a sent in-app notice of the no", async () => {
      const mail = (await settle(() => noticesOf(id.raiser, "loop.case.decided", "mail"), "the no reaches the raiser by mail")).at(-1)!;
      expect(mail).toMatchObject({ status: "skipped", lastError: "sandbox", address: emailOf(RAISER, SLUG) });
      expect(mail.text).toContain(REASON_NOT_NOW);
      const app = await noticesOf(id.raiser, "loop.case.decided", "inapp");
      expect(app).toHaveLength(1);
      expect(app[0]).toMatchObject({ status: "sent", address: null });
    });

    // ── not now comes back on its date ──────────────────────────────────────────────────────────────────────────────
    await test.step("on its date the clock reopens the case on the desk with a new answer date, once, and tells the desk and the raiser", async () => {
      const day = new Date(`${revisitDate}T12:00:00Z`);
      await runClockOnce(new Date(day.getTime() - 3 * 86_400_000)); // before its date: nothing
      expect(await eventsOf("case.reopened", notNow)).toHaveLength(0);
      await runClockOnce(day);
      await runClockOnce(day); // however often it runs
      await runClockOnce(new Date(day.getTime() + 86_400_000));
      const reopened = await eventsOf("case.reopened", notNow);
      expect(reopened).toHaveLength(1);
      expect(reopened[0]).toMatchObject({ actor: "system:clock", actorUserId: null, source: "clock", payload: { why: "revisit" } });
      expect(typeof (reopened[0].payload as { dueDay?: number }).dueDay).toBe("number");
      expect((reopened[0].payload as { toRoleHolderId?: string }).toRoleHolderId).toBe(seat.desk);
      expect((reopened[0].payload as { dueDay: number }).dueDay).toBeGreaterThan(reopened[0].day);
      await dispatchOnce();
      const raiser = await settle(() => noticesOf(id.raiser, "loop.case.reopened", "mail"), "the raiser is told the case came back");
      expect(raiser[0]).toMatchObject({ status: "skipped", lastError: "sandbox", address: emailOf(RAISER, SLUG) });
      expect((await noticesOf(id.raiser, "loop.case.reopened", "inapp"))[0]).toMatchObject({ status: "sent" });
      const desk = await settle(() => noticesOf(id.desk, "loop.case.reopened", "mail"), "the desk is told the case is back");
      expect(desk[0]).toMatchObject({ status: "skipped", address: emailOf(DESK, SLUG) });
    });

    // ── passes: the third is Send up ────────────────────────────────────────────────────────────────────────────────
    const passed = `${SLUG}-case-pass`;
    await raise(passed, "Gauge calibration on line 3 belongs to nobody");

    await test.step("the desk passes it to the deputy with a reason", async () => {
      const page = await signIn(browser, DESK);
      await page.goto(`/${SLUG}/inbox`);
      await page.getByRole("main").getByText("Gauge calibration on line 3").first().click();
      await (await yourMove(page, /^Pass on/)).click();
      await page.getByRole("dialog").getByRole("button", { name: new RegExp(DEPUTY) }).click();
      await page.locator("textarea").fill(WHY_PASS);
      await page.getByRole("dialog").getByRole("button", { name: `Pass to ${DEPUTY}` }).click();
      await expect.poll(async () => (await eventsOf("case.handed", passed)).length).toBe(1);
      expect((await eventsOf("case.handed", passed))[0]).toMatchObject({ actorUserId: id.desk, payload: { why: WHY_PASS, toRoleHolderId: seat.deputy } });
      await page.context().close();
    });

    await test.step("the deputy sends it back as Not mine, which counts as a pass", async () => {
      const page = await signIn(browser, DEPUTY);
      await page.goto(`/${SLUG}/inbox`);
      await page.getByRole("main").getByText("Gauge calibration on line 3").first().click();
      await (await yourMove(page, /^Pass on/)).click();
      await page.getByRole("dialog").getByRole("button", { name: /Not mine: send it back/ }).click();
      await page.locator("textarea").fill(WHY_BACK);
      await page.getByRole("dialog").getByRole("button", { name: /^Send it back to/ }).click();
      await expect.poll(async () => (await eventsOf("case.handed", passed)).length).toBe(2);
      expect((await eventsOf("case.handed", passed))[1]).toMatchObject({ actorUserId: id.deputy, payload: { back: true, toRoleHolderId: seat.desk, why: WHY_BACK } });
      await page.context().close();
    });

    await test.step("two passes by people are the limit: the third can only go up, to the seat above, which then has it", async () => {
      const page = await signIn(browser, DESK);
      await page.goto(`/${SLUG}/inbox`);
      await page.getByRole("main").getByText("Gauge calibration on line 3").first().click();
      await (await yourMove(page, /^Pass on/)).click();
      await expect(page.getByTestId("hand-up-line")).toContainText(ABOVE); // no list of people any more: the seat above the desk
      await page.locator("textarea").fill(WHY_UP);
      await page.getByRole("dialog").getByRole("button", { name: "Send it up" }).click();
      await expect.poll(async () => (await eventsOf("case.handed", passed)).length).toBe(3);
      expect((await eventsOf("case.handed", passed))[2]).toMatchObject({ actorUserId: id.desk, payload: { up: true, toRoleHolderId: seat.above, why: WHY_UP } });
      await page.context().close();
      const top = await signIn(browser, ABOVE);
      await top.goto(`/${SLUG}/inbox`);
      await expect(top.getByRole("main").getByText("Gauge calibration on line 3").first()).toBeVisible();
      await top.context().close();
      const mail = await settle(() => noticesOf(id.above, "loop.case.handed", "mail"), "the seat above is told");
      expect(mail[0]).toMatchObject({ status: "skipped", lastError: "sandbox", address: emailOf(ABOVE, SLUG) });
    });

    // ── a form opened before the second pass is refused by the server ───────────────────────────────────────────────
    const stale = `${SLUG}-case-stale`;
    await raise(stale, "Crane booking for the changeover is first come first served");
    await test.step("an ordinary pass sent from a form that was opened before the second pass is refused, and nothing is written", async () => {
      const page = await signIn(browser, DESK);
      await page.goto(`/${SLUG}/inbox`);
      await page.getByRole("main").getByText("Crane booking for the changeover").first().click();
      await (await yourMove(page, /^Pass on/)).click();
      await page.getByRole("dialog").getByRole("button", { name: new RegExp(DEPUTY) }).click();
      await page.locator("textarea").fill(WHY_PASS);
      // The page learns nothing more from now on (it refreshes itself every few seconds): its form stays the one of a first pass.
      await page.route(/_rsc=/, (route) => route.abort());
      await append("case.handed", DESK, id.desk, stale, { to: DEPUTY, toRoleHolderId: seat.deputy, why: WHY_PASS });
      await append("case.handed", DEPUTY, id.deputy, stale, { to: DESK, toRoleHolderId: seat.desk, why: WHY_BACK, back: true });
      await page.getByRole("dialog").getByRole("button", { name: `Pass to ${DEPUTY}` }).click();
      await expect(page.getByText(/Send it up, or ask a manager/)).toBeVisible();
      expect(await eventsOf("case.handed", stale), "only the two passes of the setup").toHaveLength(2);
      await page.context().close();
    });

    // ── a check-in left late goes to the deputy, then to the seat above ────────────────────────────────────────────
    const late = `${SLUG}-case-late`;
    await test.step("a discussion whose check-in is escalation_days late is handled like a late answer: the deputy, then the seat above", async () => {
      await raise(late, "Torque wrench calibration interval is not written down anywhere", 21);
      await append("case.discussion", DESK, id.desk, late, { invited: [], missing: "Which interval the standard names" }, 21);
      const deadline = await settle(async () => (await eventsOf("clock.due", late)).filter((e) => (e.payload as { kind?: string }).kind === "deadline"), "the late check-in gets a deadline fact");
      expect(deadline[0].payload).toMatchObject({ kind: "deadline", toRoleHolderId: seat.deputy });
      const toDeputy = await settle(async () => (await eventsOf("case.handed", late)).filter((e) => (e.payload as { why?: string }).why === "deadline"), "the deputy takes the case");
      expect(toDeputy[0]).toMatchObject({ actor: "system:clock", payload: { toRoleHolderId: seat.deputy } });
      const above = await settle(async () => (await eventsOf("case.handed", late)).filter((e) => (e.payload as { why?: string }).why === "escalation"), "the seat above takes the case");
      expect(above[0]).toMatchObject({ actor: "system:clock", payload: { toRoleHolderId: seat.above } });
      const reminder = await settle(() => noticesOf(id.above, "reminder.escalation", "mail"), "the seat above is reminded");
      expect(reminder[0]).toMatchObject({ status: "skipped", lastError: "sandbox", address: emailOf(ABOVE, SLUG) });
    });

    // ── the second look, answered by the deputy, never by who said no ───────────────────────────────────────────────
    const again = `${SLUG}-case-again`;
    const AGAIN = "Gauge standard for the torque wrench is needed before the next audit";
    await raise(again, AGAIN);
    await test.step("the desk says no (does not fit); the raiser asks for a second look, which reaches the deputy and not the one who said no", async () => {
      const page = await signIn(browser, DESK);
      await openNoSheet(page, AGAIN);
      await sendNo(page, /Does not fit a goal/, REASON_NO_FIT, false);
      await expect.poll(async () => (await eventsOf("case.decided", again)).length).toBe(1);
      await page.context().close();

      const raiser = await signIn(browser, RAISER);
      await raiser.goto(`/${SLUG}/cases/${again}`);
      await expect(raiser.getByTestId("no-block")).toContainText("Does not fit a goal or a standard");
      await expect(raiser.getByTestId("no-block")).toContainText(REASON_NO_FIT);
      await raiser.getByTestId("second-look-ask").click();
      await raiser.locator(`#appeal-text-${again}`).fill(APPEAL);
      await raiser.getByRole("button", { name: "Send the request" }).click();
      await expect.poll(async () => (await eventsOf("case.appealed", again)).length).toBe(1);
      expect((await eventsOf("case.appealed", again))[0]).toMatchObject({ actorUserId: id.raiser, payload: { text: APPEAL, toRoleHolderId: seat.deputy } });
      await raiser.context().close();

      const mail = await settle(() => noticesOf(id.deputy, "loop.case.appealed", "mail"), "the deputy is asked");
      expect(mail[0]).toMatchObject({ status: "skipped", lastError: "sandbox", address: emailOf(DEPUTY, SLUG) });
      expect(mail[0].text).toContain(APPEAL);
      expect(await noticesOf(id.desk, "loop.case.appealed"), "the one who said no is not asked").toHaveLength(0);
    });

    await test.step("the one who said no cannot answer it, not even once they hold the deputy's role too", async () => {
      const page = await signIn(browser, DESK);
      await page.goto(`/${SLUG}/cases/${again}`);
      await expect(page.getByTestId("second-look-asked")).toBeVisible();
      await expect(page.getByTestId("second-look-answer-open")).toHaveCount(0);
      const extra = await addSeat(companyId, deputyRoleId, DESK, id.desk);
      await page.reload();
      await expect(page.getByTestId("second-look-asked")).toBeVisible();
      await expect(page.getByTestId("second-look-answer-open")).toHaveCount(0);
      // A role the one who said no holds is struck from the desk (D18): the seat goes again, so the deputy answers next.
      await getDb().orgRoleHolder.deleteMany({ where: { companyId, id: extra } });
      await page.context().close();
    });

    let secondNoDate = "";
    await test.step("the deputy reopens the case; the desk decides again the same day with a not-now", async () => {
      const page = await signIn(browser, DEPUTY);
      await page.goto(`/${SLUG}/cases/${again}`);
      await page.getByTestId("second-look-answer-open").click();
      await page.getByLabel("Reopen the case").check();
      await page.locator(`#appeal-reason-${again}`).fill(REASON_SECOND);
      await page.getByRole("button", { name: "Send the answer" }).click();
      await expect.poll(async () => (await eventsOf("case.appeal.decided", again)).length).toBe(1);
      expect((await eventsOf("case.appeal.decided", again))[0]).toMatchObject({ actorUserId: id.deputy, payload: { uphold: false, reason: REASON_SECOND } });
      await page.context().close();
      const raiser = await settle(() => noticesOf(id.raiser, "loop.case.appeal.decided", "mail"), "the raiser is told the second look reopened it");
      expect(raiser[0]).toMatchObject({ status: "skipped", lastError: "sandbox", address: emailOf(RAISER, SLUG) });
      expect(raiser[0].text).toContain(REASON_SECOND);

      // The case is open on the owner's desk again: the desk decides again, the same day.
      const desk = await signIn(browser, DESK);
      await openNoSheet(desk, AGAIN);
      secondNoDate = (await sendNo(desk, /^Not now/, REASON_AGAIN, true)) ?? "";
      await expect.poll(async () => (await eventsOf("case.decided", again)).length).toBe(2);
      const days = new Set([...(await eventsOf("case.decided", again)), ...(await eventsOf("case.appeal.decided", again))].map((e) => e.day));
      expect(days.size, "the no, the reopen and the new no are one day, told apart by their place in the log").toBe(1);
      await desk.context().close();
    });

    await test.step("the new not-now comes back on its date, once: the first no, a no longer standing, does not", async () => {
      const day = new Date(`${secondNoDate}T12:00:00Z`);
      await runClockOnce(day);
      await runClockOnce(day);
      await runClockOnce(new Date(day.getTime() + 3 * 86_400_000));
      const reopened = await eventsOf("case.reopened", again);
      expect(reopened).toHaveLength(1);
      expect(reopened[0]).toMatchObject({ actor: "system:clock", payload: { why: "revisit" } });
      expect(reopened[0].idemKey, "the second cycle of the case").toMatch(/^clk:revisit:.+:1$/);
    });

    // ── a sandbox sends nothing outside ─────────────────────────────────────────────────────────────────────────────
    await test.step("a sandbox sent no mail and no Teams message: every outside row is skipped, every in-app row is sent", async () => {
      await dispatchOnce();
      const rows = await db().outboxMessage.findMany({ where: { companyId } });
      expect(rows.filter((r) => r.channel === "teams" || r.channel === "webhook"), "Teams and webhook rows").toHaveLength(0);
      const outside = rows.filter((r) => r.channel !== "inapp");
      expect(outside.length).toBeGreaterThan(0);
      expect(outside.every((r) => r.status === "skipped" && r.lastError === "sandbox"), "every outside row is skipped").toBe(true);
      expect(rows.filter((r) => r.channel === "inapp").every((r) => r.status === "sent" && r.sentAt !== null && r.address === null)).toBe(true);
    });
  });
});
