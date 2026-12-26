// The CaseView projection reads each thing it needs once per run (lib/db/projections/case-view.ts), and its rows are what a rebuild from
// the whole log and the loaders the pages use give: status, desk, days, last event and, above all, the keys that open the case.
import { afterAll, beforeAll, expect, it } from "vitest";
import { reduce } from "@/features/cases/reducer";
import { accessKeys, type VisCtx } from "@/features/cases/visibility";
import { getDb } from "@/lib/db/client";
import { loadSeed } from "@/lib/db/companies";
import { loadLog } from "@/lib/db/events";
import { loadSeats } from "@/lib/db/holders";
import { loadKnowledge, loadMembers } from "@/lib/db/knowledge";
import { projectCases, rebuildProjections } from "@/lib/db/projections/case-view";
import { generateMusterwerk } from "../../prisma/generators/musterwerk";

const db = getDb();
const NOW = new Date("2026-11-11T09:00:00Z");
let companyId = "";

beforeAll(async () => {
  await db.company.deleteMany({});
  ({ companyId } = await generateMusterwerk(db, { slug: "case-view-reads", people: 200, weeks: 6, seed: 7, now: NOW }));
  // Two people of a unit without a seat: their unit comes from their department, so the units and the seats reach the keys.
  const unit = await db.orgUnit.findFirstOrThrow({ where: { companyId }, orderBy: { sort: "asc" } });
  const raisers = await db.caseView.findMany({ where: { companyId, fromUserId: { not: null } }, select: { fromUserId: true }, distinct: ["fromUserId"], take: 2, orderBy: { caseId: "asc" } });
  await db.user.updateMany({ where: { companyId, id: { in: raisers.flatMap((r) => r.fromUserId ?? []) } }, data: { dept: unit.name, managerId: null } });
}, 120_000);

afterAll(async () => {
  await db.company.deleteMany({});
  await db.$disconnect();
});

const rowsNow = async () =>
  (await db.caseView.findMany({ where: { companyId }, orderBy: { caseId: "asc" }, omit: { updatedAt: true } })).map((r) => ({ ...r, accessKeys: [...r.accessKeys].sort() }));

it("the rows are the whole log's, by one case at a time and by a rebuild", async () => {
  const [seed, seats, knowledge, members, log] = await Promise.all([
    loadSeed("case-view-reads"), loadSeats(companyId), loadKnowledge(companyId), loadMembers(companyId), loadLog(companyId, NOW),
  ]);
  const state = reduce({ ...seed!, seats }, log);
  const roles = knowledge.roles.map((r) => ({ id: r.id, orgUnitId: r.orgUnitId, reportsToId: r.reportsToId }));
  const ctx: VisCtx = { seats, roles, projects: state.projects, members, approvals: seed!.approvals };
  const last = new Map((await db.caseEvent.groupBy({ by: ["targetId"], where: { companyId }, _max: { seq: true } })).map((g) => [g.targetId, g._max.seq]));
  const expected = state.cases.map((c) => ({ id: c.id, status: c.status, seat: c.assigneeSeatId, due: c.dueDay, seq: last.get(c.id), keys: accessKeys(c, ctx).sort() })).sort((a, b) => (a.id < b.id ? -1 : 1));
  const seen = (rows: Awaited<ReturnType<typeof rowsNow>>) => rows.map((r) => ({ id: r.caseId, status: r.status, seat: r.assigneeSeatId, due: r.dueDay, seq: r.lastSeq, keys: r.accessKeys })).sort((a, b) => (a.id < b.id ? -1 : 1));

  await db.caseView.deleteMany({ where: { companyId } });
  for (const c of state.cases) await projectCases(companyId, [c.id], NOW);
  const oneByOne = await rowsNow();
  expect(seen(oneByOne)).toEqual(expected);
  await rebuildProjections(companyId, NOW);
  expect(await rowsNow()).toEqual(oneByOne);
  expect(expected.length).toBeGreaterThan(30);
}, 120_000);

it("one run reads the seats, units, roles, routes, goals and the calendar once, and the case's events once", async () => {
  const { caseId } = await db.caseView.findFirstOrThrow({ where: { companyId }, orderBy: { caseId: "asc" } });
  const reads: Record<string, number> = {};
  const g = globalThis as unknown as { __nextupDb?: unknown };
  const plain = g.__nextupDb;
  g.__nextupDb = db.$extends({ query: { $allModels: { $allOperations({ model, operation, args, query }) {
    if (/^(find|groupBy|aggregate|count)/.test(operation)) reads[model] = (reads[model] ?? 0) + 1;
    return query(args);
  } } } });
  try {
    await projectCases(companyId, [caseId], NOW);
  } finally {
    g.__nextupDb = plain;
  }
  expect(reads).toMatchObject({ OrgRoleHolder: 1, OrgUnit: 1, OrgRole: 1, RoutingRule: 1, Goal: 1, CompanyCalendar: 1, Company: 1 });
  expect(reads.CaseEvent).toBeLessThanOrEqual(3); // the yes that names it, its own events, its project's
}, 60_000);
