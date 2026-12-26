// The reads of the event log by kind and by the project a yes names must be able to use their indexes. The second one matches only
// while Prisma writes `payload: { path, equals }` the way the migration does, so the SQL Prisma really sends is what is explained here.
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { getDb } from "@/lib/db/client";
import { walkLog } from "@/lib/db/log-walk";

const sent: { query: string; params: string }[] = [];
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }] });
let companyId = "";

beforeAll(async () => {
  companyId = (await db.company.create({ data: { slug: `event-indexes-${crypto.randomUUID().slice(0, 8)}`, name: "Indexes", seedJson: {} } })).id;
  // Enough events that reading them all costs more than an index: 6,000 comments and 300 yeses, each opening a project.
  const row = (i: number, type: string, payload: object) => ({ id: `${companyId}-${type}-${i}`, companyId, day: 1, type, actor: "x", targetId: `c${i % 300}`, payload });
  await db.caseEvent.createMany({ data: Array.from({ length: 6000 }, (_, i) => row(i, "case.commented", { text: "A comment as long as people write them." })) });
  await db.caseEvent.createMany({ data: Array.from({ length: 300 }, (_, i) => row(i, "case.decided", { answer: "yes", projectId: `p${i}` })) });
  await db.$executeRaw`ANALYZE "CaseEvent"`;
  db.$on("query", (e) => { sent.push(e); });
});
afterAll(async () => {
  await db.company.deleteMany({ where: { id: companyId } });
  await db.$disconnect();
});

/** The plans of the reads of CaseEvent `read` sends. */
async function plansOf(read: () => Promise<unknown>): Promise<string> {
  sent.length = 0;
  await read();
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  const queries = sent.filter((q) => /FROM ("public"\.)?"CaseEvent"/.test(q.query));
  expect(queries.length).toBeGreaterThan(0);
  const plans: string[] = [];
  for (const q of queries) {
    // sequential: one connection, a handful of queries
    const rows = await db.$queryRawUnsafe<{ "QUERY PLAN": string }[]>(`EXPLAIN ${q.query}`, ...(JSON.parse(q.params) as unknown[]));
    plans.push(rows.map((r) => r["QUERY PLAN"]).join("\n"));
  }
  return plans.join("\n");
}

it("finds the yes that names a project by index", async () => {
  expect(await plansOf(() => walkLog(db as unknown as ReturnType<typeof getDb>, companyId, { projects: [] }, ["p1"]))).toContain("CaseEvent_yes_projectId_idx");
});

it("finds the yeses of many projects by the same index, and the same events as one project at a time", async () => {
  const walk = (targets: string[]) => walkLog(db as unknown as ReturnType<typeof getDb>, companyId, { projects: [] }, targets);
  const many = Array.from({ length: 60 }, (_, i) => `p${i}`);
  expect(await plansOf(() => walk(many))).toContain("CaseEvent_yes_projectId_idx");
  const single = new Set<string>();
  for (const p of many) for (const r of await walk([p])) single.add(r.id); // sequential: one connection
  expect(new Set((await walk(many)).map((r) => r.id))).toEqual(single);
  expect(single.size).toBeGreaterThan(60);
});

it("finds the events of one kind, and of every idea.* kind, by index", async () => {
  expect(await plansOf(() => db.caseEvent.findMany({ where: { companyId, type: "case.raised" }, orderBy: { seq: "asc" } }))).toMatch(/CaseEvent_companyId_type_seq_idx[\s\S]*type = /);
  expect(await plansOf(() => db.caseEvent.findMany({ where: { companyId, type: { startsWith: "idea." } } }))).toMatch(/CaseEvent_companyId_type_seq_idx[\s\S]*type ~>=~ 'idea\.'/);
});
