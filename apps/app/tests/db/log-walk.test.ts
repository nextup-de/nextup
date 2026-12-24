// The one walk (lib/db/log-walk.ts) behind loadLogAround and withCaseLock: both read the same events for a target, and
// those events reduce to what the whole log gives. The links the two used to follow differently: a provisional yes,
// the projects a case is a seed source of, and a chain longer than the walk's rounds.
import { afterAll, beforeAll, expect, it } from "vitest";
import type { EventLog } from "@/features/cases/events";
import { reduce } from "@/features/cases/reducer";
import { EMPTY_SEED } from "@/features/company/empty";
import { toSeedJson } from "@/features/company/parse";
import type { Seed } from "@/features/company/types";
import { withCaseLock } from "@/lib/db/case-lock";
import { getDb } from "@/lib/db/client";
import { loadLog, loadLogAround } from "@/lib/db/events";

const db = getDb();
const slug = "log-walk";
let companyId = "";
const seed: Seed = {
  ...EMPTY_SEED,
  projects: [{ id: "seeded", title: "From the seed", sources: ["k5"], lead: "Lee", members: [], openedDay: -3, openedBy: "Lee", authors: ["Ann"], routeId: null }],
};
const LINKS = 12;

let at = 0;
const event = (id: string, type: string, target: string, payload: object) =>
  db.caseEvent.create({ data: { id, companyId, day: 0, type, actor: "Dee", targetId: target, payload, ts: new Date(Date.UTC(2026, 11, 1, 8, ++at)) } });
const RUN = { approvals: [{ kind: "role", roleId: "r1" }], stepDueDay: 9, lead: "Lee", title: "Draft" };

beforeAll(async () => {
  await db.company.deleteMany({ where: { slug } });
  companyId = (await db.company.create({ data: { slug, name: slug, seedJson: toSeedJson(EMPTY_SEED) as object } })).id;
  for (let k = 1; k <= 6; k++) await event(`r${k}`, "case.raised", `k${k}`, { title: `Case ${k}` });
  // Drafts that wait for approval: opened by the provisional yes, one named, one not.
  await event("v1", "case.provisional", "k1", { ...RUN, projectId: "named" });
  await event("g1", "project.goal", "named", { goal: "Less scrap" });
  await event("v2", "case.provisional", "k2", RUN);
  await event("g2", "project.goal", "p_v2", { goal: "Fewer calls" });
  // A provisional yes that asks to join a project another case opened.
  await event("d3", "case.decided", "k3", { answer: "yes", projectId: "open", lead: "Lee" });
  await event("v4", "case.provisional", "k4", { ...RUN, projectId: "open" });
  // k5 is a source of a project of the seed; no event says so.
  await event("s5", "project.step.added", "seeded", { stepId: "st1", text: "First step" });
  // A chain: case i names projects i and i + 1.
  for (let i = 0; i < LINKS; i++) {
    await event(`ca${i}`, "case.decided", `c${i}`, { answer: "yes", projectId: `chain${i}` });
    await event(`cb${i}`, "case.decided", `c${i}`, { answer: "yes", projectId: `chain${i + 1}` });
  }
});
afterAll(async () => {
  await db.company.deleteMany({ where: { slug } });
  await db.$disconnect();
});

const idsOf = (log: EventLog) => log.events.map((e) => e.id);
const locked = (caseId: string) => withCaseLock(companyId, seed, caseId, async (_tx, log) => log);

it("the lock and loadLogAround read the same events of a case", async () => {
  for (const id of ["k1", "k2", "k3", "k4", "k5", "k6", "c0", `c${LINKS - 1}`]) {
    expect(idsOf(await locked(id)), id).toEqual(idsOf(await loadLogAround(companyId, seed, [id])));
  }
});

it.each([["k1", "named"], ["k2", "p_v2"]])("a draft waiting for approval comes with its case %s and is found by its own id %s", async (caseId, projectId) => {
  const whole = reduce(seed, await loadLog(companyId));
  const draft = whole.projects.find((p) => p.id === projectId);
  expect(draft?.waitsForApproval).toBe(true);
  for (const target of [caseId, projectId]) {
    const part = reduce(seed, await loadLogAround(companyId, seed, [target]));
    expect({ ...part.projects.find((p) => p.id === projectId), number: 0 }, target).toEqual({ ...draft, number: 0 });
    expect(part.cases.find((c) => c.id === caseId), target).toEqual(whole.cases.find((c) => c.id === caseId));
  }
});

it("a provisional yes that asks to join brings the project and its other case", async () => {
  expect(idsOf(await locked("k4"))).toEqual(["r3", "r4", "d3", "v4"]);
});

it("the project a case is a seed source of comes along", async () => {
  expect(idsOf(await locked("k5"))).toEqual(["r5", "s5"]);
});

it("an unrelated case brings only its own events", async () => {
  expect(idsOf(await locked("k6"))).toEqual(["r6"]);
});

it("a chain longer than the rounds falls back to the whole log", async () => {
  const all = idsOf(await loadLog(companyId));
  expect(idsOf(await loadLogAround(companyId, seed, ["c0"]))).toEqual(all);
  expect(idsOf(await locked("c0"))).toEqual(all);
});
