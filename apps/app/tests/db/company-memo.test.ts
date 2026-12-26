// TST-FL1-1: the per-process memory of company reads (src/lib/db/company-memo.ts) is seen through by this process's own writes.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_SEED } from "@/features/company/empty";
import { toSeedJson } from "@/features/company/parse";
import { NO_KNOWLEDGE, type Knowledge } from "@/features/knowledge";
import { getDb } from "@/lib/db/client";
import { loadApprovalConfig } from "@/lib/db/approvals-config";
import { loadCalendar } from "@/lib/db/calendar";
import { companyPeople, findCompanyBySlug, loadSeed } from "@/lib/db/companies";
import { forgetMemo } from "@/lib/db/company-memo";
import { appendEventRow } from "@/lib/db/events";
import { loadSeats } from "@/lib/db/holders";
import { loadKnowledge, loadMembers, replaceKnowledge } from "@/lib/db/knowledge";
import { loadLoopRules } from "@/lib/db/loop";
import { rebuildProjections } from "@/lib/db/projections/case-view";
import { loadUnitPeople, pseudonymLabelsFor } from "@/lib/db/pseudonymise";
import { loadCompanyRules } from "@/lib/db/rules";
import { mayOpen } from "@/lib/db/viewer-log";
import { personLinksFor } from "@/server/read-models/people";

const db = getDb();
const id = () => crypto.randomUUID();
let companyId = "";

const knowledge = (holder: string): Knowledge => {
  const unit = id();
  const role = id();
  return {
    ...NO_KNOWLEDGE,
    units: [{ id: unit, key: "U", name: "Unit", kind: "dept", headcount: 1, parentId: null, sort: 0 }],
    roles: [{ id: role, orgUnitId: unit, title: "Lead", reportsToId: null, decides: [], spendLimitEur: null, skills: [], sort: 0 }],
    holders: [{ id: id(), roleId: role, name: holder, userId: null, sort: 0 }],
  };
};

beforeAll(async () => {
  companyId = (await db.company.create({ data: { slug: "memo-" + id().slice(0, 8), name: "Memo", seedJson: {} } })).id;
  await replaceKnowledge(companyId, knowledge("First"));
});

afterEach(() => {
  vi.unstubAllEnvs();
  forgetMemo();
});

afterAll(async () => {
  await db.company.deleteMany({ where: { id: companyId } });
});

describe("company memo through the client", () => {
  it("keeps seats between reads while on, and a write through this client shows at once", async () => {
    vi.stubEnv("COMPANY_CACHE_MS", "600000");
    expect((await loadSeats(companyId)).map((s) => s.label)).toEqual(["First"]);
    // A write this client cannot see (raw SQL, as another process would make it): the old value is kept.
    await db.$executeRaw`UPDATE "OrgRoleHolder" SET "name" = 'Raw' WHERE "companyId" = ${companyId}`;
    expect((await loadSeats(companyId)).map((s) => s.label)).toEqual(["First"]);
    // A write through the client forgets, so the next read is the table.
    await replaceKnowledge(companyId, knowledge("Second"));
    expect((await loadSeats(companyId)).map((s) => s.label)).toEqual(["Second"]);
    expect((await loadKnowledge(companyId)).holders.map((h) => h.name)).toEqual(["Second"]);
  });

  it("reads the table every time while off", async () => {
    expect((await loadSeats(companyId)).map((s) => s.label)).toEqual(["Second"]);
    await db.$executeRaw`UPDATE "OrgRoleHolder" SET "name" = 'Third' WHERE "companyId" = ${companyId}`;
    expect((await loadSeats(companyId)).map((s) => s.label)).toEqual(["Third"]);
  });
});

// What decides who may do and open what must change with the write that changes it, however long reads are kept: every test here keeps them
// for ten minutes and never waits.
describe("which writes forget, and what", () => {
  const SLUGS = ["memo-access", "memo-other"];
  const one = { id: "", lead: "", next: "", worker: "", seat: "" };
  let otherId = "";

  async function company(slug: string) {
    const c = await db.company.create({ data: { slug, name: slug, stage: "pilot", seedJson: toSeedJson(EMPTY_SEED) as object, config: { create: {} } } });
    const user = async (name: string, role: string) => (await db.user.create({ data: { companyId: c.id, name, email: `${name}@${slug}.example`, role } })).id;
    const [lead, next, worker] = [await user("lead", "leader"), await user("next", "leader"), await user("worker", "member")];
    const [unit, top, desk, seat] = [id(), id(), id(), id()];
    const role = (rid: string, title: string, reportsToId: string | null) => ({ id: rid, orgUnitId: unit, title, reportsToId, decides: [], spendLimitEur: null, skills: [], sort: 0 });
    await replaceKnowledge(c.id, {
      ...NO_KNOWLEDGE,
      units: [{ id: unit, key: "U", name: "Unit", kind: "dept", headcount: 3, parentId: null, sort: 0 }],
      roles: [role(top, "Lead", null), role(desk, "Worker", top)],
      holders: [{ id: seat, roleId: top, name: "Lead", userId: lead, sort: 0 }, { id: id(), roleId: desk, name: "Worker", userId: worker, sort: 1 }],
    });
    return { id: c.id, lead, next, worker, seat };
  }

  /** Every kept read of a company, asked once. */
  const readAllKept = (companyId: string, slug: string) => Promise.all([
    findCompanyBySlug(slug), loadSeed(slug), companyPeople(companyId), loadSeats(companyId), loadKnowledge(companyId), loadMembers(companyId), loadCompanyRules(companyId),
    loadApprovalConfig(companyId), loadCalendar(companyId), loadLoopRules(companyId), pseudonymLabelsFor(companyId), loadUnitPeople(companyId), personLinksFor(companyId),
  ]);
  /** Which of them came from memory: the same object as before, not an equal one. */
  const kept = async (companyId: string, slug: string, before: unknown[]) => (await readAllKept(companyId, slug)).map((v, i) => v === before[i]);

  beforeAll(async () => {
    await db.company.deleteMany({ where: { slug: { in: SLUGS } } });
    Object.assign(one, await company(SLUGS[0]));
    otherId = (await company(SLUGS[1])).id;
    await appendEventRow(one.id, { id: id(), day: 0, type: "case.raised", actor: "worker", targetId: "memo-case", payload: { title: "t", body: "b", routeId: null, assignee: "Nobody", kind: "problem" } }, { actorUserId: one.worker });
    await rebuildProjections(one.id);
  });
  beforeEach(() => { vi.stubEnv("COMPANY_CACHE_MS", "600000"); });
  afterAll(async () => { await db.company.deleteMany({ where: { slug: { in: SLUGS } } }); });

  it("keeps everything through the writes every request and every tick makes", async () => {
    const before = await readAllKept(one.id, SLUGS[0]);
    expect(await kept(one.id, SLUGS[0], before)).toEqual(before.map(() => true));
    const at = new Date();
    await db.notifyCursor.createMany({ data: [{ companyId: one.id }], skipDuplicates: true });
    await db.notifyCursor.update({ where: { companyId: one.id }, data: { leaseUntil: at } });
    await db.clockLease.createMany({ data: [{ companyId: one.id, leaseUntil: at }], skipDuplicates: true });
    await db.outboxMessage.create({ data: { companyId: one.id, channel: "inapp", key: id(), template: "t", locale: "en", subject: "s", text: "t" } });
    const token = await db.apiToken.create({ data: { companyId: one.id, name: "n", hash: id(), scopes: [] } });
    await db.apiToken.updateMany({ where: { id: token.id, companyId: one.id }, data: { lastUsedAt: at } });
    await appendEventRow(one.id, { id: id(), day: 0, type: "case.commented", actor: "worker", targetId: "memo-case", payload: { text: "x" } }, { actorUserId: one.worker });
    expect(await kept(one.id, SLUGS[0], before)).toEqual(before.map(() => true));
  });

  it("forgets the company a structure write names and leaves the others", async () => {
    const mine = await readAllKept(one.id, SLUGS[0]);
    const theirs = await readAllKept(otherId, SLUGS[1]);
    await db.companyRule.createMany({ data: [{ companyId: one.id, key: "memo.test", value: {} }] });
    expect(await kept(one.id, SLUGS[0], mine)).toEqual(mine.map(() => false));
    expect(await kept(otherId, SLUGS[1], theirs)).toEqual(theirs.map(() => true));
  });

  it("a seat that changes hands opens and closes a case at once", async () => {
    const may = (userId: string) => mayOpen(one.id, { userId, role: "leader" }, "memo-case");
    expect([await may(one.lead), await may(one.next)]).toEqual([true, false]);
    await db.orgRoleHolder.updateMany({ where: { id: one.seat, companyId: one.id }, data: { userId: one.next } });
    expect([await may(one.lead), await may(one.next)]).toEqual([false, true]);
    await db.$transaction(async (tx) => { await tx.orgRoleHolder.updateMany({ where: { id: one.seat, companyId: one.id }, data: { userId: one.lead } }); });
    expect([await may(one.lead), await may(one.next)]).toEqual([true, false]);
  });

  it("a role, a person and a setting count at once", async () => {
    expect((await loadSeed(SLUGS[0]))?.managerUserIds).toEqual([]);
    await db.user.update({ where: { id: one.next, companyId: one.id }, data: { role: "manager" } });
    expect((await loadSeed(SLUGS[0]))?.managerUserIds).toEqual([one.next]);

    expect((await loadMembers(one.id)).find((m) => m.userId === one.next)).toMatchObject({ managerId: null, unitId: null });
    await db.user.update({ where: { id: one.next, companyId: one.id }, data: { managerId: one.lead, dept: "Unit" } });
    expect((await loadMembers(one.id)).find((m) => m.userId === one.next)).toMatchObject({ managerId: one.lead, unitId: expect.any(String) });
    await db.user.update({ where: { id: one.next, companyId: one.id }, data: { active: false } });
    expect((await loadMembers(one.id)).some((m) => m.userId === one.next)).toBe(false);

    expect((await loadLoopRules(one.id)).fastLaneEur).toBe(5000);
    await db.companyConfig.update({ where: { companyId: one.id }, data: { fastLaneEur: 1 } });
    expect((await loadLoopRules(one.id)).fastLaneEur).toBe(1);
    expect((await findCompanyBySlug(SLUGS[0]))?.stage).toBe("pilot");
    await db.company.update({ where: { id: one.id }, data: { stage: "live" } });
    expect((await findCompanyBySlug(SLUGS[0]))?.stage).toBe("live");
  });

  it("a company that was not there is found once it is made", async () => {
    const slug = "memo-new";
    await db.company.deleteMany({ where: { slug } });
    expect(await findCompanyBySlug(slug)).toBeNull();
    const made = await db.company.create({ data: { slug, name: slug, seedJson: {} } });
    expect((await findCompanyBySlug(slug))?.id).toBe(made.id);
    await db.company.delete({ where: { id: made.id } });
    expect(await findCompanyBySlug(slug)).toBeNull();
  });

  it("what another request reads before the commit is forgotten with the commit", async () => {
    const holder = async () => (await loadSeats(one.id)).find((s) => s.id === one.seat)?.userId;
    const seatTo = (userId: string) => ({ where: { id: one.seat, companyId: one.id }, data: { userId } });
    // Interactive: the write is done, the commit is not; the reader still sees, and keeps, the old holder.
    await db.$transaction(async (tx) => {
      await tx.orgRoleHolder.updateMany(seatTo(one.worker));
      expect(await holder()).toBe(one.lead);
    });
    expect(await holder()).toBe(one.worker);
    // A list of writes: the last statement holds the commit back while the other request reads.
    const done = db.$transaction([db.orgRoleHolder.updateMany(seatTo(one.lead)), db.$executeRaw`SELECT pg_sleep(0.6)`]);
    await new Promise((r) => setTimeout(r, 300));
    expect(await holder()).toBe(one.worker);
    await done;
    expect(await holder()).toBe(one.lead);
  });
});
