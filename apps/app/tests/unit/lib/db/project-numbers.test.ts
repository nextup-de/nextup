// The projects a log opens, in order, read from its decisions alone (lib/db/project-numbers.ts), must be the ones the reducer opens.
import { describe, expect, it } from "vitest";
import type { CaseEvent, CaseEventType } from "@/features/cases/events";
import { reduce } from "@/features/cases/reducer";
import { EMPTY_SEED } from "@/features/company/empty";
import { openedInOrder } from "@/lib/db/project-numbers";

/** The same row of numbers for the same start (mulberry32). */
function dice(seed: number): (sides: number) => number {
  let a = seed;
  return (sides) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % sides;
  };
}

/** A log of decisions of every kind on a few cases, the ones the server would refuse now among them. */
function someLog(seed: number): CaseEvent[] {
  const roll = dice(seed), events: CaseEvent[] = [];
  let n = 0;
  const add = (type: CaseEventType, target: string, by: string | null, payload: CaseEvent["payload"]) => {
    events.push({ id: `e${seed}_${++n}`, ts: 0, day: n, type, actor: by ?? "system:approvals", actorUserId: by, target, payload });
  };
  const cases = ["a", "b", "c", "d", "e"];
  for (const c of cases) add("case.raised", c, "u_raiser", { title: c, body: "", assignee: "Lee" });
  for (let i = 0; i < 25; i++) {
    const c = cases[roll(cases.length)], name = `p${roll(6)}`;
    const now = reduce(EMPTY_SEED, { events, day: n }), kase = now.cases.find((x) => x.id === c)!, run = kase.approvals;
    const approver = { title: "Boss", roleId: "r", limitEur: null } as never;
    switch (roll(6)) {
      case 0: add("case.decided", c, "u_lee", { answer: "yes", projectId: name }); break;
      case 1: add("case.decided", c, "u_lee", { answer: roll(2) ? "yes" : "no", reason: "r" }); break;
      case 2: add("case.provisional", c, "u_lee", { approvals: [approver], ...(roll(2) ? { projectId: name } : {}), ...(roll(2) ? { parallel: true } : {}) }); break;
      case 3: case 4:
        if (!run) break;
        add("case.approval", c, "u_boss", { runId: run.runId, stepId: run.steps[0].id, dueRev: 0, approvalAnswer: "yes" });
        add("case.decided", c, null, { answer: "yes", ...(run.projectId ? { projectId: run.projectId } : {}) });
        break;
      default:
        if (kase.decided?.projectId) add("project.stopped", kase.decided.projectId, "u_lee", { why: "w" });
        if (kase.decided) add("case.reopened", c, "u_lee", { why: "stopped" });
    }
  }
  return events;
}
const rowsOf = (events: CaseEvent[]) => events
  .filter((e) => ["case.decided", "case.provisional", "case.reopened", "case.appeal.decided"].includes(e.type))
  .map((e) => ({ id: e.id, type: e.type, actorUserId: e.actorUserId ?? null, targetId: e.target, payload: e.payload }));

describe("openedInOrder", () => {
  it("opens what the reducer opens, in its order, over 300 made-up logs", () => {
    let projects = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const events = someLog(seed), whole = reduce(EMPTY_SEED, { events, day: 99 }).projects.map((p) => p.id);
      expect(openedInOrder(rowsOf(events), []), `log ${seed}`).toEqual(whole);
      projects += whole.length;
    }
    expect(projects).toBeGreaterThan(600);
  });

  it("counts the seed's projects first and never twice", () => {
    expect(openedInOrder([{ id: "x", type: "case.decided", actorUserId: "u", targetId: "a", payload: { answer: "yes", projectId: "s2" } }], ["s1", "s2"])).toEqual(["s1", "s2"]);
  });
});
