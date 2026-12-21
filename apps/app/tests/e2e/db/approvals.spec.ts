// GAT acceptance (plan GAT, GAT-Z1): a review and an approval each hold a desk with a deadline, on a real company (sandbox stage, empty template) with
// the AI, Teams, Jira and Microsoft 365 off (D4). One test, the steps of the plan:
//  1. before any approval setting a raise without a route lands on the first manager role's seat, not on the head of the org chart (D16, D30);
//  2. an admin sets the review role, a council and a role rule for the route on Settings -> Approvals; the spend limits of the desk (5k) and of the
//     plant manager (25k) come from the org;
//  3. a raise lands on the review seat and is forwarded to its desk; the desk records a 12k cost; the clock adds the approvals the rules ask for as
//     steps before the desk's yes (Kevin, 30 Nov 2026, nextup#1046) - the budget approver, the council secretary and the role holder -, who find their
//     step in /inbox and answer in any order; Set up project waits until the last yes, then the desk's yes opens the draft;
//  4. a step nobody answered is reminded once, three working days after it was asked, and nothing follows;
//  5. one approver's no stops the yes; the desk rejects the idea with what would make it a yes; the raiser changes it and sends it again, and the
//     rules ask every approver afresh in a new round.
// Notices are outbox rows: a sandbox skips every outside row and sends every in-app row; nothing here reads delivered mail.
//
// Set up in the database where the UI is not the point: the org, and the raises that only need to exist. The clock is moved by running it with a later
// `now`, as tests/db/approvals-clock.test.ts does. Own company, made straight in the database and deleted at the end, like case-no.spec.ts and project-results.spec.ts.
import type { Browser, Page } from "@playwright/test";
import { expect, passSecondFactor, publishIdea, test, vis, openIdeaDetails } from "../helpers";
import { DEFAULT_CALENDAR } from "../../../src/features/clock";
import { dateOfWorkday, workdayOf } from "../../../src/features/clock/calendar";
import { getDb } from "../../../src/lib/db/client";
import { reduce } from "../../../src/features/cases/reducer";
import { loadSeed } from "../../../src/lib/db/companies";
import { appendEventRow, loadLog } from "../../../src/lib/db/events";
import { loadSeats } from "../../../src/lib/db/holders";
import { addRole, addSeat, addUnit, saveRoute } from "../../../src/lib/db/org-edit";
import { createToken } from "../../../src/lib/db/tokens";
import { dispatchOnce } from "../../../src/server/notify/dispatch";
import { runClockOnce } from "../../../src/server/scheduler/clock";
import { createTestCompany, deleteTestCompany, emailOf } from "./company-fixture";

const STAMP = Date.now().toString(36);
const SLUG = `gat-${STAMP}`;
test.skip(!process.env.DATABASE_URL, "needs DATABASE_URL (.env.local)");
// A click that waits for ever would hold the test until its timeout; none of these should wait longer than this.
test.use({ actionTimeout: 20_000 });

const RAISER = "Rosa Raiserwood"; // member
const DESK = "Quentin Qualityfield"; // leader, Quality lead (spend limit 5k): the route's owner, says the yes, leads the draft
const IDEA_MANAGER = "Ivy Ideafield"; // leader, Idea manager: the review role
const DIRECTOR = "Dora Directorfield"; // leader, Director: the head of the org chart, not a manager
const PLANT = "Paula Plantbridge"; // manager, Plant manager (spend limit 25k): the first manager role, the budget approver
const SAFETY = "Sven Safetyfield"; // leader, Safety officer: a role rule for the route
const SECRETARY = "Sam Secretaryfield"; // leader, Council secretary: records the council's outcome
const UNIT = "QA";
const ROLE = { director: "Director", plant: "Plant manager", desk: "Quality lead", review: "Idea manager", safety: "Safety officer", secretary: "Council secretary" } as const;
const ROUTE = { key: "r-gat", type: "Changeover" } as const;

// A raise keeps about 50 characters of its first line as the title.
const ROUTELESS = "Window latches in the packing hall stick";
const FIRST_IDEA = "Changeover on line 3 needs a second crane";
const SECOND_IDEA = "Changeover on line 4 needs a crane for long dies";
const THIRD_IDEA = "Changeover on line 5 needs a crane for wide dies";
const COST_BASIS = "Supplier quote of 3 November";
const COUNCIL = "Investment council";
const REFUSAL = "It does not serve a goal of this year and it would break the plant budget";

const codes = new Map<string, string>();
let companyId = "";
let n = 0;
type Person = "raiser" | "desk" | "ideaManager" | "director" | "plant" | "safety" | "secretary";
const id: Record<Person, string> = { raiser: "", desk: "", ideaManager: "", director: "", plant: "", safety: "", secretary: "" };
const seat: Record<"director" | "plant" | "desk" | "review" | "safety" | "secretary", string> = { director: "", plant: "", desk: "", review: "", safety: "", secretary: "" };
const role: Record<keyof typeof ROLE, string> = { director: "", plant: "", desk: "", review: "", safety: "", secretary: "" };

/** Today's working-day number, the way the app counts it on a sandbox company (the default calendar). */
const D = workdayOf(new Date(), DEFAULT_CALENDAR);
/** A moment on working day `day`: what the clock is run with to be "later". */
const on = (day: number) => new Date(`${dateOfWorkday(day, DEFAULT_CALENDAR)}T10:00:00Z`);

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

/** The case raised with this title, once the raise is in the log (the page says "Open the case" a moment before the append is there). */
async function caseIdOf(title: string): Promise<string> {
  let found: string | null = null;
  await expect.poll(async () => {
    const rows = await db().caseEvent.findMany({ where: { companyId, type: "case.raised" }, select: { targetId: true, payload: true } });
    found = rows.find((r) => (r.payload as { title?: string }).title === title)?.targetId ?? null;
    return found !== null;
  }, { message: `the case raised as "${title}"`, timeout: 20_000 }).toBe(true);
  return found as unknown as string;
}

/** The clock and the planner until `rows` finds something: for notices that follow a UI action, or a clock day. */
async function settle<T>(rows: () => Promise<T[]>, message: string, day?: number): Promise<T[]> {
  let found: T[] = [];
  await expect.poll(async () => {
    await runClockOnce(day === undefined ? undefined : on(day));
    await dispatchOnce();
    found = await rows();
    return found.length;
  }, { message, timeout: 45_000, intervals: [500, 1_000, 2_000] }).toBeGreaterThan(0);
  return found;
}

const stampedSeat = async (caseId: string) => ((await eventsOf("case.raised", caseId))[0].payload as { assigneeRoleHolderId?: string | null }).assigneeRoleHolderId ?? null;

/** Append an event the way the app would store it, as `actor`. */
async function append(type: string, actor: string, actorUserId: string, targetId: string, payload: Record<string, unknown>) {
  const r = await appendEventRow(companyId, { id: `${SLUG}-e${n++}`, day: 0, type, actor, targetId, payload } as never, { actorUserId });
  if (!r.ok) throw new Error(r.error);
}

/** An idea of the raiser on the route's desk, open to everyone: the raise the server would have stamped with review off. */
const raiseOnDesk = (caseId: string, title: string) =>
  append("case.raised", RAISER, id.raiser, caseId, { kind: "idea", title, body: "The setters wait for the crane at every changeover.", assignee: DESK, assigneeRoleHolderId: seat.desk, fromDept: UNIT, routeId: ROUTE.key, visibility: "everyone" });

/** The steps the clock added for the rules (as system:clock), oldest first. */
const ruleSteps = async (caseId: string) => (await eventsOf("case.step.added", caseId)).filter((e) => e.actor === "system:clock");

/** The company's cases and projects as the app reduces them now. */
async function stateNow() {
  const company = await db().company.findUniqueOrThrow({ where: { id: companyId }, select: { slug: true } });
  const seed = (await loadSeed(company.slug))!;
  return reduce({ ...seed, seats: await loadSeats(companyId) }, await loadLog(companyId));
}

/** The row of a step waiting for the person in /inbox, if there is one. */
const approvalRow = (page: Page, title: string) => page.locator('[data-testid="inbox-row"][data-kind="step"]').filter({ hasText: title });

/** Opens the case from its row in /inbox; a click right after the page loads may land before it is hydrated, so it is made again until the case is open. */
async function openFromInbox(page: Page, title: string, caseId: string) {
  await expect(async () => {
    await approvalRow(page, title).click();
    // One idea page, /idea?id= (16 Nov 2026): the row links there, not to /cases/<id>.
    await expect(page).toHaveURL(new RegExp(`/idea\\?id=${caseId}$`), { timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
}

test.describe("GAT acceptance: a review and an approval each hold a desk with a deadline", () => {
  test.beforeAll(async () => {
    const made = await createTestCompany({
      slug: SLUG, name: `GAT ${STAMP}`, template: "empty", stage: "sandbox",
      people: [
        { name: RAISER, role: "member", dept: UNIT, email: emailOf(RAISER, SLUG) },
        { name: DESK, role: "leader", dept: UNIT, email: emailOf(DESK, SLUG) },
        { name: IDEA_MANAGER, role: "leader", dept: UNIT, email: emailOf(IDEA_MANAGER, SLUG) },
        { name: DIRECTOR, role: "leader", dept: UNIT, email: emailOf(DIRECTOR, SLUG) },
        { name: PLANT, role: "manager", dept: UNIT, email: emailOf(PLANT, SLUG) },
        { name: SAFETY, role: "leader", dept: UNIT, email: emailOf(SAFETY, SLUG) },
        { name: SECRETARY, role: "leader", dept: UNIT, email: emailOf(SECRETARY, SLUG) },
      ],
    });
    for (const [name, code] of made) codes.set(name, code);
    companyId = (await db().company.findUniqueOrThrow({ where: { slug: SLUG }, select: { id: true } })).id;
    id.raiser = await userId(RAISER); id.desk = await userId(DESK); id.ideaManager = await userId(IDEA_MANAGER); id.director = await userId(DIRECTOR);
    id.plant = await userId(PLANT); id.safety = await userId(SAFETY); id.secretary = await userId(SECRETARY);

    // The org: the director heads the chart and is no manager; the plant manager (a manager, limit 25k) reports to the director; the desk (limit 5k), the
    // idea manager, the safety officer and the council secretary report to the plant manager. The seats are written in this order: the director's is
    // first by sort, the plant manager's is the first one held by a manager.
    const unit = await addUnit(companyId, "gat-z1", { key: UNIT, name: UNIT, kind: "dept", headcount: 0, parentId: null });
    const add = (title: string, reportsToId: string | null, spendLimitEur: number | null) => addRole(companyId, "gat-z1", { orgUnitId: unit, title, reportsToId, decides: [], spendLimitEur });
    role.director = await add(ROLE.director, null, null);
    role.plant = await add(ROLE.plant, role.director, 25_000);
    role.desk = await add(ROLE.desk, role.plant, 5_000);
    role.review = await add(ROLE.review, role.plant, null);
    role.safety = await add(ROLE.safety, role.plant, null);
    role.secretary = await add(ROLE.secretary, role.plant, null);
    seat.director = await addSeat(companyId, role.director, DIRECTOR, id.director);
    seat.plant = await addSeat(companyId, role.plant, PLANT, id.plant);
    seat.desk = await addSeat(companyId, role.desk, DESK, id.desk);
    seat.review = await addSeat(companyId, role.review, IDEA_MANAGER, id.ideaManager);
    seat.safety = await addSeat(companyId, role.safety, SAFETY, id.safety);
    seat.secretary = await addSeat(companyId, role.secretary, SECRETARY, id.secretary);

    // D4: nothing that calls out is on, and every notice of the loop and the reminders goes by mail (skipped on a sandbox).
    await db().companyConfig.update({ where: { companyId }, data: { notifications: true, noticeChannels: { loop: "mail", reminders: "mail" } } });
    const config = await db().companyConfig.findUniqueOrThrow({ where: { companyId } });
    expect(config.aiRouting, "AI routing").toBe(false);
    expect(config.assistant, "the raise assistant").toBe(false);
    expect(config.n8n, "n8n").toBe(false);
    expect(await db().integration.count({ where: { companyId, on: true } }), "integrations switched on (Teams, Jira)").toBe(0);
    expect(await db().connection.count({ where: { companyId } }), "Microsoft 365 connections").toBe(0);
    expect(await db().company.count({ where: { id: companyId, stage: "sandbox" } })).toBe(1);
    expect(await db().companyRule.count({ where: { companyId, key: { in: ["review", "approval_rules", "councils", "triage_role", "fallback_role"] } } }), "no approval settings yet").toBe(0);

    // The planner starts at the newest event the first time it sees a company: one pass now, events after it.
    await dispatchOnce();
  });

  test.afterAll(async () => {
    if (process.env.GAT_KEEP) return;
    await deleteTestCompany(SLUG);
  });

  test("GAT acceptance: a review and an approval each hold a desk with a deadline", async ({ browser, request }) => {
    test.setTimeout(900_000);

    // ── before any setting: the first manager role's seat ─────────────────────────────────────────────────────────
    await test.step("a raise without a route lands on the first manager role's seat, not on the head of the org chart", async () => {
      // The raise page always names a desk, and a desk is a route's owner; a raise with no route comes from API v1 (or the floor, or Teams). Same server
      // steps (D34): the seat is stamped by the server, whatever the client sends.
      const token = await createToken(companyId, "gat-acceptance", ["cases:write", "cases:read"]);
      const res = await request.post(`/api/v1/${SLUG}/cases`, {
        headers: { authorization: `Bearer ${token}` },
        data: { title: ROUTELESS, body: "The latches freeze shut and nobody can open the windows.", kind: "problem", raisedByUserId: id.raiser, routeHint: null, externalId: null },
      });
      expect(res.status(), await res.text()).toBe(201);
      const caseId = await caseIdOf(ROUTELESS);
      const payload = (await eventsOf("case.raised", caseId))[0].payload as Record<string, unknown>;
      expect(payload.routeId ?? null, "no route fits").toBeNull();
      expect(await stampedSeat(caseId), "the first manager role's seat").toBe(seat.plant);
      expect(await stampedSeat(caseId), "not the head of the org chart").not.toBe(seat.director);
      expect(payload.review, "no review is switched on").toBeUndefined();
      await saveRoute(companyId, "gat-z1", { key: ROUTE.key, type: ROUTE.type, keywords: ["changeover", "crane"], ownerRoleId: role.desk, deputyRoleId: role.review, buddyRoleId: null, wait: "3 d" });
    });

    // ── the settings, in the UI ───────────────────────────────────────────────────────────────────────────────────
    const MEETING = D + 2; // the council's first meeting, a working day ahead
    await test.step("an admin sets the review role, a council and a role rule for the route on Settings -> Approvals", async () => {
      const page = await signIn(browser, PLANT);
      await page.goto(`/${SLUG}/settings/approvals`);
      // The switch is mounted once: the hidden copy a streamed page holds for a moment after a load goes, and one is left.
      await expect(page.getByTestId("settings-approvals-review-on")).toHaveCount(1);
      await vis(page, "settings-approvals-review-on").check();
      await vis(page, "settings-approvals-review-role").selectOption(role.review);
      // The council first: the rules below can name it before it is saved.
      await vis(page, "settings-approvals-add-council").click();
      const council = vis(page, "settings-approvals-council-0");
      await council.locator('[name="council.0.name"]').fill(COUNCIL);
      await council.locator('[name="council.0.secretary"]').selectOption(role.secretary);
      await council.locator('[name="council.0.every"]').fill("10");
      await council.locator('[name="council.0.first"]').fill(dateOfWorkday(MEETING, DEFAULT_CALENDAR));
      await council.locator('[name="council.0.members"]').selectOption([role.plant, role.secretary]);
      await vis(page, "settings-approvals-add-rule").click();
      const first = vis(page, "settings-approvals-rule-0");
      const councilOption = first.locator('[name="rule.0.approver"] option').filter({ hasText: COUNCIL });
      await first.locator('[name="rule.0.approver"]').selectOption((await councilOption.getAttribute("value")) ?? "");
      await first.locator('[name="rule.0.route"]').selectOption(ROUTE.key);
      await vis(page, "settings-approvals-add-rule").click();
      const second = vis(page, "settings-approvals-rule-1");
      await second.locator('[name="rule.1.approver"]').selectOption(`role:${role.safety}`);
      await second.locator('[name="rule.1.route"]').selectOption(ROUTE.key);
      await vis(page, "settings-approvals-save").click();
      await expect(vis(page, "settings-approvals-saved")).toBeVisible();

      const rows = await db().companyRule.findMany({ where: { companyId, key: { in: ["review", "approval_rules", "councils"] } } });
      const value = (key: string) => rows.find((r) => r.key === key)?.value as Record<string, unknown> & unknown[];
      expect(value("review")).toMatchObject({ on: true, roleId: role.review });
      expect(value("councils")).toMatchObject([{ name: COUNCIL, secretaryRoleId: role.secretary, everyDays: 10, firstDay: MEETING, memberRoleIds: expect.arrayContaining([role.plant, role.secretary]) }]);
      expect(value("approval_rules")).toMatchObject([{ kind: "council", routeKey: ROUTE.key, minEur: null }, { kind: "role", roleId: role.safety, routeKey: ROUTE.key, minEur: null }]);
      await page.context().close();
    });

    // ── a raise lands on the review seat and is forwarded ─────────────────────────────────────────────────────────
    let first = "";
    await test.step("a raise lands on the review seat; the idea manager forwards it to its desk, and cannot say yes", async () => {
      const raiser = await signIn(browser, RAISER);
      await raiser.goto(`/${SLUG}/raise`);
      await publishIdea(raiser, FIRST_IDEA, ROLE.desk);
      first = await caseIdOf(FIRST_IDEA);
      const raised = (await eventsOf("case.raised", first))[0].payload as Record<string, unknown>;
      expect(raised).toMatchObject({ routeId: ROUTE.key, review: true, reviewDueDay: D + 2 });
      expect(await stampedSeat(first), "the review seat, not the route's owner").toBe(seat.review);
      await raiser.context().close();

      const page = await signIn(browser, IDEA_MANAGER);
      await page.goto(`/${SLUG}/cases/${first}`);
      await expect(vis(page, "review-block")).toBeVisible();
      await expect(page.getByRole("button", { name: "Set up project" }), "the review forwards, the desk says yes").toHaveCount(0);
      await vis(page, "review-route").selectOption(ROUTE.key);
      await vis(page, "review-forward").click();
      await expect.poll(async () => (await eventsOf("case.reviewed", first)).length).toBe(1);
      expect((await eventsOf("case.reviewed", first))[0].payload).toMatchObject({ outcome: "forward", routeId: ROUTE.key, toRoleHolderId: seat.desk });
      await page.context().close();
      const told = await settle(() => noticesOf(id.desk, "loop.case.reviewed", "inapp"), "the new desk is told");
      expect(told[0]).toMatchObject({ status: "sent" });
    });

    await test.step("the desk records a 12k cost; the clock adds the rules' approvals as steps, and Set up project waits for them", async () => {
      const page = await signIn(browser, DESK);
      await page.goto(`/${SLUG}/cases/${first}`);
      await openIdeaDetails(page); // the cost is folded under Details on the idea's page (DESIGN_RULES §9, Kevin 7 Dec 2026)
      await vis(page, "case-cost-eur").fill("12000");
      await vis(page, "case-cost-basis").fill(COST_BASIS);
      await vis(page, "case-cost-save").click();
      await expect(vis(page, "case-cost-flag")).toBeVisible();
      await expect.poll(async () => (await eventsOf("case.costed", first)).length).toBe(1);
      expect((await eventsOf("case.costed", first))[0].payload).toMatchObject({ eur: 12_000, basis: COST_BASIS });

      // The people, each through the head of their step: the budget approver (the plant manager covers 12k above the desk's 5k) with the amount,
      // the council through its secretary, the role rule through the safety officer.
      await expect.poll(async () => { await runClockOnce(); return (await ruleSteps(first)).length; }, { timeout: 45_000 }).toBe(3);
      // One clock run adds all three at once, so their order is not fixed.
      expect((await ruleSteps(first)).map((e) => e.payload)).toEqual(expect.arrayContaining([
        expect.objectContaining({ stepKind: "approval", toUserId: id.plant, amountEur: 12_000 }),
        expect.objectContaining({ stepKind: "approval", toUserId: id.secretary }),
        expect.objectContaining({ stepKind: "approval", toUserId: id.safety }),
      ]));
      await page.goto(`/${SLUG}/idea?id=${first}`);
      await expect(vis(page, "idea-steps")).toBeVisible();
      await expect(vis(page, "decide-setup")).toBeDisabled();
      await expect(page.getByTestId("your-move")).toContainText("After every step is done");
      expect(await eventsOf("case.provisional", first), "no approval run of the old way").toHaveLength(0);
      await page.context().close();
    });

    // ── the approvals, at once ────────────────────────────────────────────────────────────────────────────────────
    await test.step("the budget approver, the council secretary and the role holder find their step in /inbox at once; the desk's yes comes after the last", async () => {
      const plant = await signIn(browser, PLANT);
      const secretary = await signIn(browser, SECRETARY);
      const safety = await signIn(browser, SAFETY);
      const inboxOf = async (page: Page) => { await page.goto(`/${SLUG}/inbox`); await page.waitForLoadState("networkidle"); };
      for (const page of [plant, secretary, safety]) { await inboxOf(page); await expect(approvalRow(page, FIRST_IDEA), "everyone is asked at once").toHaveCount(1); }

      // Any order: the secretary, the safety officer, then the plant manager. Each sees only their own answer buttons.
      for (const page of [secretary, safety, plant]) {
        await openFromInbox(page, FIRST_IDEA, first);
        await expect(page.getByTestId("step-approve")).toHaveCount(1);
        await vis(page, "step-approve").click();
      }
      await expect.poll(async () => (await eventsOf("case.step.answered", first)).length).toBe(3);
      for (const page of [plant, secretary, safety]) { await inboxOf(page); await expect(approvalRow(page, FIRST_IDEA), "answered").toHaveCount(0); await page.context().close(); }
      let s = await stateNow();
      expect(s.projects.filter((p) => p.sources.includes(first)), "no draft before the desk's yes").toHaveLength(0);

      const desk = await signIn(browser, DESK);
      await desk.goto(`/${SLUG}/idea?id=${first}`);
      await expect(vis(desk, "decide-setup")).toBeEnabled();
      // One step (Kevin, 4 Dec 2026): Set up project says yes with the desk as lead and opens the draft with its Set up window.
      await vis(desk, "decide-setup").click();
      await expect(desk).toHaveURL(/\/projects\/[^/?]+\?setup=1$/);
      await expect(desk.getByRole("dialog").getByRole("heading", { name: "Set up project" })).toBeVisible();
      await expect.poll(async () => (await eventsOf("case.decided", first)).length).toBe(1);
      const yes = (await eventsOf("case.decided", first))[0];
      expect(yes).toMatchObject({ actorUserId: id.desk });
      await desk.context().close();
      s = await stateNow();
      const drafts = s.projects.filter((p) => p.sources.includes(first));
      expect(drafts, "one draft").toHaveLength(1);
      expect(yes.payload).toMatchObject({ answer: "yes", projectId: drafts[0].id, draft: true });
      expect(drafts[0]).toMatchObject({ draft: true, openedDay: yes.day, deciderUserId: id.desk });
    });

    // ── one reminder, three working days after ────────────────────────────────────────────────────────────────────
    const second = `${SLUG}-case-second`;
    await test.step("a step nobody answered is reminded once, three working days after it was asked, and nothing follows", async () => {
      await raiseOnDesk(second, SECOND_IDEA);
      // No cost, so no budget step: the council through its secretary and the safety officer.
      await expect.poll(async () => { await runClockOnce(); return (await ruleSteps(second)).length; }, { timeout: 45_000 }).toBe(2);
      expect((await ruleSteps(second)).map((e) => (e.payload as { toUserId?: string }).toUserId)).toEqual([id.secretary, id.safety]);
      const facts = async () => (await eventsOf("clock.due", second)).filter((e) => (e.payload as { kind?: string }).kind === "step");
      await runClockOnce(on(D + 2));
      expect(await facts(), "not before three working days").toHaveLength(0);
      await runClockOnce(on(D + 3));
      expect((await facts()).map((e) => (e.payload as { userId?: string }).userId).sort()).toEqual([id.secretary, id.safety].sort());
      // Weeks later: no second reminder, no hand-over, no escalation to a manager.
      await runClockOnce(on(D + 20));
      expect(await facts(), "nothing after the one reminder").toHaveLength(2);
      expect((await eventsOf("case.handed", second)), "no hand-over").toHaveLength(0);
    });

    // ── one no stops the yes; reject is not final ─────────────────────────────────────────────────────────────────
    const third = `${SLUG}-case-third`;
    await test.step("one no stops the yes; the desk rejects with what would make it a yes; the raiser changes the idea and sends it again", async () => {
      await raiseOnDesk(third, THIRD_IDEA);
      await append("case.costed", DESK, id.desk, third, { eur: 12_000, basis: COST_BASIS });
      await expect.poll(async () => { await runClockOnce(); return (await ruleSteps(third)).length; }, { timeout: 45_000 }).toBe(3);

      const plant = await signIn(browser, PLANT);
      await plant.goto(`/${SLUG}/inbox`);
      await plant.waitForLoadState("networkidle");
      await openFromInbox(plant, THIRD_IDEA, third);
      await vis(plant, "step-refuse").click();
      await vis(plant, "step-answer-text").fill(REFUSAL);
      await vis(plant, "step-answer-send").click();
      await expect.poll(async () => (await eventsOf("case.step.answered", third)).length).toBe(1);
      expect((await eventsOf("case.step.answered", third))[0].payload).toMatchObject({ stepAnswer: "no", text: REFUSAL });
      await plant.context().close();

      const desk = await signIn(browser, DESK);
      await desk.goto(`/${SLUG}/idea?id=${third}`);
      await expect(vis(desk, "decide-setup")).toBeDisabled();
      await expect(desk.getByTestId("your-move")).toContainText("An approval said no");
      await desk.context().close();
      // The reject itself is the No sheet of case-no.spec.ts; here it is written as the desk would.
      await append("case.decided", DESK, id.desk, third, { answer: "no", reason: REFUSAL, changeIf: "A quote under the plant manager's limit" });

      const raiser = await signIn(browser, RAISER);
      await raiser.goto(`/${SLUG}/idea?id=${third}`);
      // The raiser's status box holds the no: its reason, what would make it a yes, and Send it again.
      const status = raiser.getByTestId("raiser-status");
      await expect(status).toContainText(REFUSAL);
      await expect(status).toContainText("A quote under the plant manager's limit");
      await status.getByTestId("idea-resend").click();
      await expect.poll(async () => (await eventsOf("case.reopened", third)).length).toBe(1);
      expect((await eventsOf("case.reopened", third))[0]).toMatchObject({ actorUserId: id.raiser, payload: { why: "resent" } });
      await raiser.context().close();

      // A new round: the earlier steps stay as history, and the rules ask every approver afresh.
      await expect.poll(async () => { await runClockOnce(); return (await ruleSteps(third)).length; }, { timeout: 45_000 }).toBe(6);
      const fresh = (await stateNow()).cases.find((c) => c.id === third)!;
      expect(fresh).toMatchObject({ status: "open", decided: null });
      expect(fresh.steps.filter((x) => x.round === 1 && x.answer === null)).toHaveLength(3);
    });

    // ── a sandbox sends no mail ───────────────────────────────────────────────────────────────────────────────────
    await test.step("a sandbox sent nothing outside: every outside row is skipped, every in-app row is sent", async () => {
      await dispatchOnce();
      const rows = await db().outboxMessage.findMany({ where: { companyId } });
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.filter((r) => r.channel === "teams" || r.channel === "webhook"), "Teams and webhook rows").toHaveLength(0);
      for (const row of rows.filter((r) => r.channel !== "inapp")) expect({ status: row.status, lastError: row.lastError }, `${row.template} (${row.channel})`).toEqual({ status: "skipped", lastError: "sandbox" });
      for (const row of rows.filter((r) => r.channel === "inapp")) expect(row.status, `${row.template} (in-app)`).toBe("sent");
      const templates = new Set(rows.map((r) => r.template));
      expect(templates.has("loop.case.reviewed"), "loop.case.reviewed").toBe(true);
    });
  });
});
