// Wave 1 efficiency: the request paths that read one case or project load only its part of the log (lib/db/events.ts
// loadLogAround) - the API's cases.get and projects.get, the events POST for project events and the Teams card
// actions. This proves the rule they rely on for the shapes the product makes: a yes that opens a project, a second
// yes that joins it, a stopped project, a merged case, a private case, steps; each target reduces to the same object
// as from the whole log, and the API's single reads equal the entries of its lists (which still read the whole log).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { reduce } from "@/features/cases/reducer";
import { EMPTY_SEED } from "@/features/company/empty";
import { seedFor } from "@/server/company-seed";
import { toSeedJson } from "@/features/company/parse";
import { maySystemAppend, type Inbound } from "@/features/integrations";
import { getDb } from "@/lib/db/client";
import { loadLog, loadLogAround } from "@/lib/db/events";
import { getCase, getProject, listCases, listProjects } from "@/server/api/read";

const db = getDb();
const slug = "eff-around";
let companyId = "";
let minute = 0;

const event = (id: string, type: string, target: string | null, payload: object) =>
  db.caseEvent.create({ data: { id, companyId, day: 0, type, actor: "x", targetId: target, payload, ts: new Date(Date.UTC(2026, 11, 1, 8, ++minute)) } });

beforeAll(async () => {
  await db.company.deleteMany({ where: { slug } });
  companyId = (await db.company.create({ data: { slug, name: slug, seedJson: toSeedJson(EMPTY_SEED) as object } })).id;
  for (let k = 1; k <= 7; k++) await event(`r${k}`, "case.raised", `k${k}`, { title: `Case ${k}`, ...(k === 7 ? { visibility: "private" } : {}) });
  await event("d2", "case.decided", "k2", { answer: "yes", reason: "Go", projectId: "pj1", lead: "Lee" });
  await event("d3", "case.decided", "k3", { answer: "yes", reason: "Same", projectId: "pj1", lead: "Lee" }); // joins pj1
  await event("d4", "case.decided", "k4", { answer: "yes", reason: "Go", projectId: "pj2", lead: "Lee" });
  await event("s1", "project.step.added", "pj1", { stepId: "st1", text: "First step" });
  await event("x2", "project.stopped", "pj2", { why: "No budget" });
  await event("m5", "case.merged", "k5", { into: "k1", note: "Same as 1" });
  await event("d6", "case.decided", "k6", { answer: "no", reason: "Not now", category: "not-now", changeIf: "Budget" });
  await event("d7", "case.decided", "k7", { answer: "yes", reason: "Go", projectId: "pj3", lead: "Lee" });
  await event("a1", "day.advanced", null, { by: 2 });
});
afterAll(async () => {
  await db.company.deleteMany({ where: { slug } });
  await db.$disconnect();
});

describe("part of the log, same state", () => {
  it("every case and every project reduces to the same object as from the whole log", async () => {
    const seed = await seedFor(slug);
    const whole = reduce(seed, await loadLog(companyId));
    expect(whole.projects.map((p) => p.id).sort()).toEqual(["pj1", "pj2", "pj3"]);
    expect(whole.projects.find((p) => p.id === "pj2")?.stopped).not.toBeNull();
    expect(whole.cases.find((c) => c.id === "k5")?.merged).not.toBeNull();
    for (const c of whole.cases) {
      const part = reduce(seed, await loadLogAround(companyId, seed, [c.id]));
      // mergedIn is the one field another case's event writes (a merge into this one); the API does not read it.
      expect({ ...part.cases.find((x) => x.id === c.id), mergedIn: [] }, c.id).toEqual({ ...c, mergedIn: [] });
      expect(part.day).toBe(whole.day);
    }
    for (const p of whole.projects) {
      const part = reduce(seed, await loadLogAround(companyId, seed, [p.id]));
      // `number` counts the projects loaded (lib/db/events.ts); no rule and no API field reads it.
      expect({ ...part.projects.find((x) => x.id === p.id), number: 0 }, p.id).toEqual({ ...p, number: 0 });
    }
  });

  it("the events POST answers a project event the same from the project's part of the log", async () => {
    const seed = await seedFor(slug);
    const whole = reduce(seed, await loadLog(companyId));
    const asks: Pick<Inbound, "type" | "target" | "payload">[] = [
      { type: "project.step.added", target: "pj1", payload: { stepId: "st1" } },
      { type: "project.step.added", target: "pj1", payload: { stepId: "st2" } },
      { type: "project.step.added", target: "pj2", payload: { stepId: "st9" } },
      { type: "project.step.moved", target: "pj1", payload: { stepId: "st1" } },
      { type: "project.step.moved", target: "pj3", payload: { stepId: "st1" } },
      { type: "project.step.added", target: "nope", payload: { stepId: "st1" } },
    ];
    for (const ev of asks) {
      const part = reduce(seed, await loadLogAround(companyId, seed, [ev.target]));
      expect(maySystemAppend(ev, part), `${ev.type} ${ev.target}`).toEqual(maySystemAppend(ev, whole));
    }
  });

  it("cases.get and projects.get answer what the lists hold, and nothing the lists hide", async () => {
    const cases = (await listCases(slug, companyId, { limit: 100 }))!.data;
    expect(cases.map((c) => c.id).sort()).toEqual(["k1", "k2", "k3", "k4", "k5", "k6"]); // k7 is private
    for (const c of cases) expect((await getCase(slug, companyId, c.id))?.data, c.id).toEqual(c);
    expect(cases.find((c) => c.id === "k4")?.state).toBe("closed"); // its project was stopped
    expect(await getCase(slug, companyId, "k7")).toBeNull();
    expect(await getCase(slug, companyId, "nope")).toBeNull();

    const projects = (await listProjects(slug, companyId, { limit: 100 }))!.data;
    expect(projects.map((p) => p.id).sort()).toEqual(["pj1", "pj2"]); // pj3 came from the private case
    for (const p of projects) expect((await getProject(slug, companyId, p.id))?.data, p.id).toEqual(p);
    expect(await getProject(slug, companyId, "pj3")).toBeNull();
    expect(await getProject(slug, companyId, "nope")).toBeNull();
  });
});
