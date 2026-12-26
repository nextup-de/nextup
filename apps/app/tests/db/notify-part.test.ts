// The notices of a run are planned from the part of the log that decides the new events' targets (server/notify/dispatch.ts logOfBatch). Here the
// same log is planned twice, from that part and from the whole log as before, and every notice must come out the same.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { reduce } from "@/features/cases/reducer";
import { appendEventRow, loadLog } from "@/lib/db/events";
import { projectNumbers } from "@/lib/db/project-numbers";
import { seedFor } from "@/server/company-seed";
import { dispatchOnce } from "@/server/notify/dispatch";
import { generateMusterwerk } from "../../prisma/generators/musterwerk";

const read = vi.hoisted(() => ({ whole: false, rows: 0, calls: 0 }));
vi.mock("@/lib/db/log-walk", async (load) => {
  const real = await load<typeof import("@/lib/db/log-walk")>();
  return {
    ...real,
    walkLog: async (...a: Parameters<typeof real.walkLog>) => {
      const [db, companyId] = a;
      const rows = read.whole ? await db.caseEvent.findMany({ where: { companyId }, orderBy: { seq: "asc" }, select: real.EVENT_SELECT }) : await real.walkLog(...a);
      read.rows += rows.length;
      read.calls++;
      return rows;
    },
  };
});

const NOW = new Date("2026-12-22T09:00:00Z");
const slug = "notify-part";
const db = getDb();
let companyId = "";
let from = 0;

/** Plans everything behind `from` and hands back the notices, without what a second run cannot repeat. */
async function noticesFrom(): Promise<unknown[]> {
  await db.outboxMessage.deleteMany({ where: { companyId } });
  await db.notifyCursor.upsert({ where: { companyId }, create: { companyId, seq: from }, update: { seq: from, leaseUntil: null, lastError: null } });
  while ((await dispatchOnce(NOW)).events > 0);
  expect(await db.notifyCursor.findUniqueOrThrow({ where: { companyId }, select: { lastError: true } })).toEqual({ lastError: null });
  const rows = await db.outboxMessage.findMany({ where: { companyId }, orderBy: { key: "asc" }, omit: { id: true, createdAt: true, sentAt: true, nextAt: true } });
  return rows;
}

beforeAll(async () => {
  await db.company.deleteMany({ where: { slug } });
  ({ companyId } = await generateMusterwerk(db, { slug, people: 500, weeks: 14, seed: 11, now: NOW }));
  await db.companyConfig.update({ where: { companyId }, data: { notifications: true, n8n: true } });
  await db.webhookSubscription.create({ data: { companyId, url: "https://hook.example/x", events: ["case.raised", "case.decided", "project.started", "project.measured"], on: true } });

  // What the generator does not write: a merge, links, a follow-up, a project two ideas join, a wait for approval, absences and a full desk.
  const open = await db.caseView.findMany({ where: { companyId, open: true, assigneeSeatId: { not: null }, fromUserId: { not: null } }, orderBy: { caseId: "asc" }, take: 12 });
  const seats = await db.orgRoleHolder.findMany({ where: { companyId, userId: { not: null } }, orderBy: { id: "asc" }, take: 200 });
  const seat = (id: string | null) => { const s = seats.find((x) => x.id === id) ?? seats[0]; return { id: s.id, name: s.name, userId: s.userId as string, roleId: s.roleId }; };
  let n = 0;
  const add = async (type: string, target: string | null, by: { name: string; userId: string } | null, payload: object) => {
    const r = await appendEventRow(companyId, { id: `np${++n}`, day: 0, type: type as "case.raised", actor: by?.name ?? "system:clock", targetId: target, payload }, { actorUserId: by?.userId ?? null, now: NOW });
    expect(r, type).toEqual({ ok: true, duplicate: false });
  };
  const [a, b, c, d, e, f, g] = open.map((v) => ({ id: v.caseId, desk: seat(v.assigneeSeatId), from: { name: "Raiser", userId: v.fromUserId as string } }));
  await add("case.linked", a.id, a.desk, { to: b.id });
  await add("case.merged", c.id, c.desk, { into: d.id, note: "Same thing" });
  await add("case.raised", "np-follow", e.from, { title: "Again", body: "b", routeId: null, assignee: e.desk.name, assigneeRoleHolderId: e.desk.id, kind: "problem", follows: e.id });
  await add("case.commented", e.id, e.desk, { text: "Between us", withUserId: e.from.userId });
  await add("case.decided", e.id, e.desk, { answer: "yes", projectId: "np-p", lead: f.desk.name, leadUserId: f.desk.userId, title: "Both", draft: true });
  await add("case.decided", f.id, f.desk, { answer: "yes", projectId: "np-p", lead: f.desk.name, leadUserId: f.desk.userId });
  await add("project.lead.answered", "np-p", f.desk, { take: true });
  await add("project.invited", "np-p", f.desk, { userId: a.desk.userId, role: "sponsor" });
  await add("project.commented", "np-p", a.desk, { text: "Good" });
  await add("case.provisional", g.id, g.desk, { approvals: [{ title: "Boss", userId: a.desk.userId, seatId: a.desk.id, label: a.desk.name, name: a.desk.name }], lead: b.desk.name, leadUserId: b.desk.userId, title: "Waits" });
  await add("case.step.added", a.id, a.desk, { stepKind: "ask", title: "More?", to: a.from.name, toUserId: a.from.userId });
  await add("person.away", null, b.desk, { userId: b.desk.userId, from: 0, to: 9999, awayId: "np-away", setBy: b.desk.userId });
  await add("desk.overloaded", a.desk.roleId, null, { roleId: a.desk.roleId, level: 20, perHolder: 21, holders: 1 });
  await add("case.handed", b.id, b.desk, { to: a.desk.name, toRoleHolderId: a.desk.id, why: "Not mine" });
  await add("case.decided", b.id, a.desk, { answer: "no", category: "duplicate", reason: "Have it", duplicateOf: a.id, thank: true });
  await add("case.withdrawn", "np-follow", e.from, {});

  // The last 1,200 events: every type there is in the log, in runs of 200.
  from = (await db.caseEvent.findMany({ where: { companyId }, orderBy: { seq: "desc" }, skip: 1200, take: 1, select: { seq: true } }))[0]?.seq ?? 0;
}, 180_000);
afterAll(async () => {
  await db.company.deleteMany({ where: { slug } });
  await db.$disconnect();
});

describe("the notices of a run", () => {
  it("number every project as the whole log does", async () => {
    const seed = await seedFor(slug);
    const whole = reduce(seed, await loadLog(companyId, NOW)).projects;
    expect(whole.length).toBeGreaterThan(50);
    expect([...await projectNumbers(companyId, [])]).toEqual(whole.map((p) => [p.id, p.number]));
  });

  it("come out the same from the part of the log as from all of it", async () => {
    Object.assign(read, { whole: true, rows: 0, calls: 0 });
    const old = await noticesFrom();
    const before = { ...read };
    Object.assign(read, { whole: false, rows: 0, calls: 0 });
    const now = await noticesFrom();
    expect(now).toEqual(old);
    expect(old.length).toBeGreaterThan(200);
    expect(read.calls).toBe(before.calls);
    expect(read.rows).toBeLessThan(before.rows);
  }, 120_000);

  it("come out the same one event at a time, as after a click", async () => {
    from = (await db.caseEvent.findMany({ where: { companyId, id: "np1" }, select: { seq: true } }))[0].seq - 1;
    const last = (await db.caseEvent.aggregate({ where: { companyId }, _max: { seq: true } }))._max.seq ?? 0;
    const oneByOne = async (whole: boolean) => {
      Object.assign(read, { whole, rows: 0, calls: 0 });
      await db.outboxMessage.deleteMany({ where: { companyId } });
      const held = await db.caseEvent.findMany({ where: { companyId, seq: { gt: from } }, orderBy: { seq: "asc" } });
      expect(held.at(-1)?.seq).toBe(last);
      await db.caseEvent.deleteMany({ where: { companyId, seq: { gt: from } } });
      await db.notifyCursor.update({ where: { companyId }, data: { seq: from, leaseUntil: null } });
      for (const row of held) {
        await db.caseEvent.create({ data: { ...row, payload: row.payload as object } });
        await dispatchOnce(NOW);
      }
      return db.outboxMessage.findMany({ where: { companyId }, orderBy: { key: "asc" }, omit: { id: true, createdAt: true, sentAt: true, nextAt: true } });
    };
    const old = await oneByOne(true);
    expect(await oneByOne(false)).toEqual(old);
    expect(old.length).toBeGreaterThan(10);
  }, 120_000);
});
