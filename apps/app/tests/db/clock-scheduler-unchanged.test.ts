// The clock does not replay a company's log while nothing it computes from has changed (server/scheduler/clock.ts):
// an event, the structure, a rule, the day or an hour gone by makes it replay again, and a run it saved would have
// written nothing.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type * as EventsModule from "@/lib/db/events";

const loads = vi.hoisted(() => ({ n: 0 }));
vi.mock("@/lib/db/events", async (load) => {
  const orig = await load<typeof EventsModule>();
  return { ...orig, loadLog: (...a: Parameters<typeof orig.loadLog>) => { loads.n++; return orig.loadLog(...a); } };
});

import { getDb } from "@/lib/db/client";
import { appendEventRow } from "@/lib/db/events";
import { runClockOnce } from "@/server/scheduler/clock";
import { company, now } from "./clock-company";

const db = getDb();
const MINUTE = 60_000;
let id = "";
let at = now.getTime();
/** The next minute's run: how many facts it wrote, and whether it replayed the log. */
async function tick(ms = MINUTE) {
  at += ms;
  loads.n = 0;
  const [run] = await runClockOnce(new Date(at));
  return { written: run.written, replayed: loads.n > 0 };
}
const settle = async () => { for (let i = 0; i < 10; i++) if (!(await tick()).replayed) return; throw new Error("the clock never settled"); };

beforeAll(async () => {
  await db.company.deleteMany({});
  id = (await company("clk-same", "sandbox")).id;
});
beforeEach(settle);
afterAll(async () => {
  await db.company.deleteMany({});
  await db.$disconnect();
});

it("an idle minute reads no log and records the run", async () => {
  expect(await tick()).toEqual({ written: 0, replayed: false });
  expect((await db.clockLease.findFirstOrThrow({ where: { companyId: id } })).lastOkAt).toEqual(new Date(at));
});

it("a run that writes is followed by a replay, until one writes nothing", async () => {
  await db.caseEvent.deleteMany({ where: { companyId: id, type: "clock.due" } });
  const runs = [await tick(), await tick(), await tick(), await tick(), await tick()];
  expect(runs[0].written).toBeGreaterThan(0);
  runs.forEach((r, i) => { if (i > 0 && runs[i - 1].written > 0) expect(r.replayed).toBe(true); });
  expect(runs.at(-1)).toEqual({ written: 0, replayed: false });
});

it("a new event makes it replay", async () => {
  await appendEventRow(id, { id: "same-new", day: 0, type: "case.raised", actor: "J. Schmidt", targetId: "same-new-case", payload: { title: "New" } }, { now: new Date(at) });
  expect((await tick()).replayed).toBe(true);
});

it("a seat, a role or a rule that changed makes it replay", async () => {
  const holder = await db.orgRoleHolder.findFirstOrThrow({ where: { companyId: id, userId: { not: null } } });
  await db.orgRoleHolder.update({ where: { id: holder.id, companyId: id }, data: { userId: null } });
  expect((await tick()).replayed).toBe(true);
  await settle();
  const role = await db.orgRole.findFirstOrThrow({ where: { companyId: id, reportsToId: { not: null } } });
  await db.orgRole.update({ where: { id: role.id, companyId: id }, data: { reportsToId: null } });
  expect((await tick()).replayed).toBe(true);
  await settle();
  const user = await db.user.findFirstOrThrow({ where: { companyId: id, role: "member" } });
  await db.user.update({ where: { id: user.id, companyId: id }, data: { role: "manager" } });
  expect((await tick()).replayed).toBe(true);
});

it("the next day makes it replay", async () => {
  expect((await tick(24 * 60 * MINUTE)).replayed).toBe(true);
});

it("an hour without a change makes it replay, and that run writes nothing", async () => {
  expect(await tick(50 * MINUTE)).toMatchObject({ replayed: false });
  expect(await tick(15 * MINUTE)).toEqual({ written: 0, replayed: true });
});
