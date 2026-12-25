// The lease against a real Postgres: of two runners asking at once one wins, on every table that carries it.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db/client";
import { claimLease, JIRA, releaseLease } from "@/lib/db/integrations";
import { claimCompanyLease, releaseCompanyLease, takeCompanyLease } from "@/lib/db/lease";
import { claimContextRun } from "@/server/settings/context-run";

const db = getDb();
const MINUTE = 60_000;
const t0 = new Date("2026-12-01T09:00:00Z");
const after = (ms: number) => new Date(t0.getTime() + ms);
const SLUGS = ["lease-a", "lease-b"];
const clear = () => db.company.deleteMany({ where: { slug: { in: SLUGS } } });
let a = "";
let b = "";

beforeAll(clear);
beforeEach(async () => {
  await clear();
  [a, b] = await Promise.all(SLUGS.map(async (slug) => (await db.company.create({ data: { slug, name: slug, seedJson: {} } })).id));
});
afterAll(async () => {
  await clear();
  await db.$disconnect();
});

const TABLES = {
  clockLease: db.clockLease,
  directoryRun: db.directoryRun,
  auditExportRun: db.auditExportRun,
  retentionRun: db.retentionRun,
};

describe.each(Object.entries(TABLES))("the lease on %s", (_name, table) => {
  const claim = (companyId: string, now: Date) => claimCompanyLease(table, companyId, MINUTE, now);

  it("goes to one of two runners that race for it, also when the row does not exist yet", async () => {
    expect((await Promise.all([claim(a, t0), claim(a, t0)])).sort()).toEqual([false, true]);
    await releaseCompanyLease(table, a);
    expect((await Promise.all([claim(a, t0), claim(a, t0)])).sort()).toEqual([false, true]);
  });

  it("is held until it runs out or is given back, and each company has its own", async () => {
    expect(await claim(a, t0)).toBe(true);
    expect(await claim(b, t0)).toBe(true);
    expect(await claim(a, after(MINUTE))).toBe(false); // to the millisecond: not over yet
    expect(await claim(a, after(MINUTE + 1))).toBe(true); // the holder died
    await releaseCompanyLease(table, a);
    expect(await claim(a, after(MINUTE + 2))).toBe(true);
    expect(await claim(b, after(1))).toBe(false); // giving back a's lease left b's alone
  });
});

it("a table whose owner makes the row first: none without it, then one of two", async () => {
  const race = () => Promise.all([takeCompanyLease(db.notifyCursor, a, MINUTE, t0), takeCompanyLease(db.notifyCursor, a, MINUTE, t0)]);
  expect(await race()).toEqual([false, false]);
  expect(await db.notifyCursor.count({ where: { companyId: a } })).toBe(0);
  await db.notifyCursor.create({ data: { companyId: a, seq: 7 } });
  expect((await race()).sort()).toEqual([false, true]);
  expect(await db.notifyCursor.findUnique({ where: { companyId: a } })).toMatchObject({ seq: 7 });
});

it("two runners race for a company's integration: one wins, and none while it is off", async () => {
  await db.integration.create({ data: { companyId: a, system: JIRA, on: true, settings: {} } });
  await db.integration.create({ data: { companyId: b, system: JIRA, on: false, settings: {} } });
  const race = (companyId: string) => Promise.all([claimLease(companyId, JIRA, MINUTE, t0), claimLease(companyId, JIRA, MINUTE, t0)]);
  expect((await race(a)).sort()).toEqual([false, true]);
  await releaseLease(a, JIRA);
  expect(await claimLease(a, JIRA, MINUTE, t0)).toBe(true);
  expect(await race(b)).toEqual([false, false]);
});

it("two runners race for a waiting context run: one wins and counts one attempt", async () => {
  await db.companyContextRun.create({ data: { companyId: a, status: "running", startedById: "u1", startedAt: t0 } });
  const [x, y] = await Promise.all([claimContextRun(a, MINUTE, t0), claimContextRun(a, MINUTE, t0)]);
  expect([x, y].filter(Boolean)).toEqual([{ attempts: 1, startedById: "u1" }]);
});
