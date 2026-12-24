// The readers that leave a part of the log in the database must say what the whole log says: an idea's comparison
// (server/ideas.ts loadIdeaCompany), for every person of a generated Musterwerk company, and the folder job's state.
import { afterAll, beforeAll, expect, it } from "vitest";
import { reduce, type State } from "@/features/cases/reducer";
import { hasClosedAudience } from "@/features/cases/visibility";
import { seedFor } from "@/server/company-seed";
import type { Seed } from "@/features/company/types";
import { folderTasks } from "@/features/files/auto-folder";
import { getDb } from "@/lib/db/client";
import { appendEventRow, loadLog, loadLogAround } from "@/lib/db/events";
import { casesFor, loadIdeaCompany } from "@/server/ideas";
import { generateMusterwerk } from "../../prisma/generators/musterwerk";

const db = getDb();
const SLUG = "idea-company";
let companyId = "";
let seed: Seed;
let state: State;

beforeAll(async () => {
  await db.company.deleteMany({});
  ({ companyId } = await generateMusterwerk(db, { slug: SLUG, people: 200, weeks: 12, seed: 7, now: new Date() }));
  seed = await seedFor(SLUG);
  // What the generator does not write: comments, a follower, a link, and people around a draft.
  const before = reduce(seed, await loadLog(companyId));
  const [a, b] = before.cases;
  const project = before.projects.find((p) => p.startedDay !== null) ?? before.projects[0];
  const [one, two] = await db.user.findMany({ where: { companyId, active: true }, orderBy: { id: "asc" }, take: 2 });
  const add = async (type: string, targetId: string, payload: object, actorUserId = one.id) => {
    const r = await appendEventRow(companyId, { id: crypto.randomUUID(), day: 0, type, actor: "x", targetId, payload } as never, { actorUserId });
    if (!r.ok) throw new Error(r.error);
  };
  await add("case.commented", a.id, { text: "A comment" });
  await add("case.followed", a.id, {});
  await add("case.linked", a.id, { to: b.id });
  await add("project.commented", project.id, { text: "A comment" });
  await add("project.member", project.id, { userId: two.id, name: two.name });
  await add("project.step.added", project.id, { stepId: "extra", text: "A step", ownerUserId: two.id });
  state = reduce(seed, await loadLog(companyId));
}, 300_000);

afterAll(async () => {
  await db.company.deleteMany({});
  await db.$disconnect();
});

it("an idea is compared with the same cases, in the same order, for everybody", async () => {
  const people = await db.user.findMany({ where: { companyId, active: true }, select: { id: true, role: true } });
  const counts = new Set<number>();
  for (const u of people) {
    const who = { userId: u.id, role: u.role as "manager", companyId };
    const whole = (await casesFor(state, who)).map((c) => {
      const { id, title, from, age, status, open, raisedDay } = c;
      return { id, title, from, age, status, open, raisedDay, closed: hasClosedAudience(c) };
    });
    const { cases, seed: used } = await loadIdeaCompany(SLUG, who);
    expect(cases, u.id).toEqual(whole);
    expect(used.goals).toEqual(seed.goals);
    counts.add(cases.length);
  }
  expect(counts.size).toBeGreaterThan(3); // different people open different cases
}, 300_000);

it("the folder job finds the same tasks from the candidates' part of the log", async () => {
  const raised = state.cases.map((c) => c.id);
  const decided = state.cases.filter((c) => c.decided).map((c) => c.id);
  for (const some of [raised.length, 5]) {
    const [r, d] = [raised.slice(-some), decided.slice(-some)];
    const tasksOf = (s: State) => folderTasks(s, r, s.cases.flatMap((c) => (d.includes(c.id) && c.decided?.answer === "yes" && c.decided.projectId ? [c.decided.projectId] : [])));
    const tasks = tasksOf(reduce(seed, await loadLogAround(companyId, seed, [...r, ...d])));
    expect(tasks).toEqual(tasksOf(state));
    expect(tasks.length).toBeGreaterThan(0);
  }
});
