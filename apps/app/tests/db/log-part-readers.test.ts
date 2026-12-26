// The request paths that answer about a page of cases, one case or one notice read only the events those need: the v1
// lists, the floor's status and the Teams cards. What they answer must be what the whole log gives. The oracle is the
// whole replay: for the lists the mapping over reduce(seed, whole log), written out here; for the floor and the cards
// the same function with loadLogAround swapped for loadLog.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { NotifyMessage } from "@nextup/contracts/public";
import type { Cursor } from "@/features/api/map";
import { reduce } from "@/features/cases/reducer";
import type * as EventsModule from "@/lib/db/events";
import type * as Connector from "@/server/teams/connector";

const NOW = new Date("2026-11-11T09:00:00Z");
const h = vi.hoisted(() => ({ whole: false, sent: [] as unknown[] }));
vi.mock("@/lib/db/events", async (load) => {
  const orig = await load<typeof EventsModule>();
  const around: typeof orig.loadLogAround = (companyId, seed, targets, now) => (h.whole ? orig.loadLog(companyId, now) : orig.loadLogAround(companyId, seed, targets, now));
  return { ...orig, loadLogAround: around, appendEventRow: async (...a: Parameters<typeof orig.appendEventRow>) => (a[1].id.startsWith("e_notify") ? { ok: true, duplicate: true } : orig.appendEventRow(...a)) };
});
vi.mock("@/server/teams/connector", async (load) => ({
  ...(await load<typeof Connector>()),
  sendActivity: async (_app: unknown, _url: string, _conversation: string, activity: unknown) => { h.sent.push(activity); return { status: 200, id: "a1" }; },
}));
vi.mock("@/server/throttle", () => ({ throttle: async () => null }));
vi.mock("@/server/floor/raise", () => ({ floorAddressLimit: async () => null }));

import { caseRefOf, decidedAtMs, decisionOf, isPrivate, pageOf, projectRefOf, raisedAtMs, type MapCtx } from "@/features/api/map";
import { seedFor } from "@/server/company-seed";
import { getDb } from "@/lib/db/client";
import { appendEventRow, loadLog } from "@/lib/db/events";
import { hashFloor } from "@/lib/db/floor";
import { saveConversation } from "@/lib/db/teams";
import { listCases, listDecisions, listProjects } from "@/server/api/read";
import { companyBaseUrl } from "@/server/case-notice";
import { floorStatus } from "@/server/floor/status";
import { teamsChannel } from "@/server/teams/channel";
import { generateMusterwerk } from "../../prisma/generators/musterwerk";
import { company as demoCompany } from "./clock-company";

const db = getDb();
const LIVE = "part-live"; // a generated company: no seed cases, weeks of events
const DEMO = "part-demo"; // a demo company: cases, decisions and projects in its seed
const ids: Record<string, string> = {};
const TEAMS_ENV = { TEAMS_APP_ID: "app-1", TEAMS_APP_PASSWORD: "x".repeat(32), TEAMS_TENANT_ID: "tenant-1" };

const wholeState = async (slug: string) => reduce(await seedFor(slug), await loadLog(ids[slug]));

let n = 0;
async function send(slug: string, type: string, target: string, payload: object, actorUserId: string | null = null) {
  const r = await appendEventRow(ids[slug], { id: `x${++n}`, day: 0, type, actor: "Dee", targetId: target, payload } as never, { actorUserId });
  if (!r.ok) throw new Error(r.error);
  return `x${n}`;
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  Object.assign(process.env, TEAMS_ENV);
  await db.company.deleteMany({});
  ids[LIVE] = (await generateMusterwerk(db, { slug: LIVE, people: 400, weeks: 6, seed: 7, now: NOW })).companyId;
  ids[DEMO] = (await demoCompany(DEMO, "demo", 4)).id;
  for (const slug of [LIVE, DEMO]) {
    // The shapes a generator does not make: a closed audience, a join, a reopened and a re-decided case, a stopped project, a question.
    const before = await wholeState(slug);
    const open = before.cases.filter((c) => c.status === "open" && !c.decided).map((c) => c.id);
    const lead = { lead: "Lee", answer: "yes", reason: "Go" };
    await send(slug, "case.raised", `${slug}-priv`, { title: "Private", visibility: "private" });
    await send(slug, "case.decided", `${slug}-priv`, { ...lead, projectId: `${slug}-pp` });
    await send(slug, "case.raised", `${slug}-ask`, { title: "Asked" });
    await send(slug, "case.asked", `${slug}-ask`, { text: "Which line?" });
    await send(slug, "case.raised", `${slug}-again`, { title: "Again" });
    await send(slug, "case.decided", `${slug}-again`, { ...lead, projectId: `${slug}-p1` });
    await send(slug, "project.stopped", `${slug}-p1`, { why: "No budget" });
    await send(slug, "case.reopened", `${slug}-again`, { why: "stopped" });
    await send(slug, "case.raised", `${slug}-twice`, { title: "Twice" });
    await send(slug, "case.decided", `${slug}-twice`, { ...lead, projectId: `${slug}-p2` });
    await send(slug, "project.stopped", `${slug}-p2`, { why: "No budget" });
    await send(slug, "case.reopened", `${slug}-twice`, { why: "stopped" });
    await send(slug, "case.decided", `${slug}-twice`, { answer: "no", reason: "Not now", category: "not-now" });
    await send(slug, "case.raised", `${slug}-draft`, { title: "Draft" });
    await send(slug, "case.provisional", `${slug}-draft`, { approvals: [{ kind: "role", roleId: "r1" }], stepDueDay: 9, lead: "Lee", title: "Waits" });
    // A project only the seed's history names; its case is closed once it stops.
    if (slug === DEMO) await send(slug, "project.stopped", "pj4", { why: "No budget" });
    if (open[0]) await send(slug, "case.decided", open[0], { ...lead, projectId: `${slug}-p3`, title: "Shared" });
    if (open[1]) await send(slug, "case.decided", open[1], { ...lead, projectId: `${slug}-p3` });
    await send(slug, "project.step.added", `${slug}-p3`, { stepId: "st1", text: "First step" });
    await send(slug, "project.help.asked", `${slug}-p3`, { stepId: "st1", text: "Who can weld?" });
  }
}, 180_000);
beforeEach(() => { h.whole = false; h.sent = []; });
afterAll(async () => {
  vi.useRealTimers();
  for (const k of Object.keys(TEAMS_ENV)) delete process.env[k];
  await db.company.deleteMany({});
  await db.$disconnect();
});

/** The three lists as the whole log gives them. */
async function listsFromWhole(slug: string) {
  const state = await wholeState(slug);
  const ctx: MapCtx = { companyId: ids[slug], baseUrl: companyBaseUrl(slug), nowMs: Date.now(), day: state.day, seats: state.seats, projects: state.projects };
  const cases = state.cases.filter((c) => !isPrivate(c)).map((c) => ({ id: c.id, at: raisedAtMs(c, ctx), data: caseRefOf(c, ctx) }));
  const decisions = state.cases.flatMap((c) => {
    const d = isPrivate(c) ? null : decisionOf(c, ctx);
    const at = decidedAtMs(c, ctx);
    return d && at !== null ? [{ id: d.id, at, data: d }] : [];
  });
  const hidden = new Set(state.cases.filter(isPrivate).map((c) => c.id));
  const projects = state.projects.filter((p) => !p.sources.some((id) => hidden.has(id)))
    .map((p) => ({ id: p.id, at: ctx.nowMs + (p.openedDay - ctx.day) * 86_400_000, data: projectRefOf(p, ctx) }));
  return { cases, decisions, projects };
}

describe.each([LIVE, DEMO])("v1 lists of %s", (slug) => {
  it.each([["cases", listCases], ["decisions", listDecisions], ["projects", listProjects]] as const)("%s: every page is the page of the whole log", async (name, list) => {
    const entries: (Cursor & { data: unknown })[] = (await listsFromWhole(slug))[name];
    expect(entries.length).toBeGreaterThan(3);
    for (const limit of [1, 7, 50, 100]) {
      let cursor: string | undefined;
      for (let page = 0; page < (limit === 1 ? 12 : 1000); page++) {
        const want = pageOf(entries, { cursor, limit });
        const got = await list(slug, ids[slug], { cursor, limit });
        expect(got, `${name} limit ${limit} page ${page}`).toEqual({ data: want.items.map((e) => e.data), page: { nextCursor: want.nextCursor } });
        if (want.nextCursor === null) break;
        cursor = want.nextCursor;
      }
    }
  });

  it("an unknown company is null, a cursor of nobody is refused", async () => {
    expect(await listCases("part-nobody", ids[slug], { limit: 5 })).toBeNull();
    for (const list of [listCases, listDecisions, listProjects]) await expect(list(slug, ids[slug], { limit: 5, cursor: "nonsense" })).rejects.toThrow("cursor is not valid");
  });
});

describe.each([LIVE, DEMO])("one case of %s", (slug) => {
  it("the floor's status is the one the whole log gives, for every case", async () => {
    const cases = (await wholeState(slug)).cases;
    const steps = new Set<string>();
    for (const [i, c] of cases.entries()) {
      const reference = String(10_000_000 + i);
      await db.floorReference.create({ data: { companyId: ids[slug], hash: hashFloor(ids[slug], reference), caseId: c.id, areaId: null } });
      h.whole = true;
      const want = await floorStatus(slug, reference, "a:device");
      h.whole = false;
      expect(want.ok).toBe(true);
      expect(await floorStatus(slug, reference, "a:device"), c.id).toEqual(want);
      if (want.ok) steps.add(want.data.view.step);
    }
    expect(steps).toContain("decided");
    expect(steps).toContain("asked");
  });

  it("the Teams cards are the ones the whole log gives, for every template and case", async () => {
    const state = await wholeState(slug);
    const holders = [...new Set(state.seats.flatMap((s) => (s.userId ? [s.userId] : [])))];
    const events = await db.caseEvent.findMany({ where: { companyId: ids[slug] }, orderBy: { seq: "asc" }, select: { id: true, type: true, targetId: true } });
    const known = new Set<string>();
    const cardOf = async (template: string, data: Record<string, unknown>, userId: string) => {
      if (!known.has(userId)) {
        await saveConversation(ids[slug], { userId, aadObjectId: `aad-${userId}`, tenantId: "tenant-1", conversationId: `conv-${userId}`, serviceUrl: "https://teams.example" });
        known.add(userId);
      }
      const message = { id: "m1", companyId: ids[slug], template, locale: "en", subject: "S", text: "T", link: "https://x.example/c", data, recipient: { userId, address: null } } as unknown as NotifyMessage;
      h.sent = [];
      const r = await teamsChannel.send(message);
      return { r, sent: h.sent };
    };
    const TEMPLATES: Record<string, string> = {
      "case.raised": "raised", "case.handed": "loop.case.handed", "case.asked": "loop.case.asked", "case.decided": "loop.case.decided",
      "case.commented": "loop.case.commented", "project.help.asked": "loop.project.help.asked", "clock.due": "reminder.deadline",
    };
    const perType = new Map<string, number>();
    let cards = 0;
    for (const e of events) {
      const template = TEMPLATES[e.type];
      const count = perType.get(e.type) ?? 0;
      if (!template || e.targetId === null || count >= 60) continue;
      perType.set(e.type, count + 1);
      const seat = state.cases.find((c) => c.id === e.targetId)?.assigneeSeatId;
      const to = state.seats.find((s) => s.id === seat)?.userId ?? holders[count % holders.length];
      const data = { caseId: e.targetId, subjectId: e.targetId, eventId: e.id };
      h.whole = true;
      const want = await cardOf(template, data, to);
      h.whole = false;
      expect(want.r.ok).toBe(true);
      expect(await cardOf(template, data, to), `${template} ${e.id}`).toEqual(want);
      if (JSON.stringify(want.sent).includes('"text":"T"') === false) cards++;
    }
    expect(cards).toBeGreaterThan(3);
    // An event of another target, and one that is gone.
    for (const eventId of [events.find((e) => e.targetId === `${slug}-ask`)!.id, "gone"]) {
      const data = { subjectId: `${slug}-twice`, eventId };
      h.whole = true;
      const want = await cardOf("loop.case.decided", data, holders[0]);
      h.whole = false;
      expect(await cardOf("loop.case.decided", data, holders[0])).toEqual(want);
    }
  }, 120_000);
});
