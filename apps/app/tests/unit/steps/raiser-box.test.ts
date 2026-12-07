// The raiser's box and stage line (features/cases/raiser-box.ts, features/cases/rows.ts overviewSteps; Paper "KEEP · Progress · …").
import { describe, expect, it } from "vitest";
import type { CaseEvent } from "@/features/cases/events";
import { raiserBox } from "@/features/cases/raiser-box";
import type { State } from "@/features/cases/reducer";
import { overviewSteps } from "@/features/cases/rows";
import { ev, raised, stateOf } from "@/features/projects/project-fixture";

const DAY = 20;
const kase = (s: State) => s.cases.find((c) => c.id === "c_a")!;
const f = (d: number) => "day " + d;
const step = (id: string, payload: CaseEvent["payload"]): CaseEvent => ({ ...ev("case.step.added", "T. Vogel", "c_a", payload, 12), id });
const no = ev("case.decided", "T. Vogel", "c_a", { answer: "no", category: "not-now", reason: "The budget is spent.", changeIf: "Next year", revisitDay: 40 }, 14);

describe("RAISER box", () => {
  it("nothing while it waits on its desk; the question when sent back; the no with what would make it a yes", () => {
    expect(raiserBox(kase(stateOf([raised()], DAY)))).toBeNull();
    expect(raiserBox(kase(stateOf([raised(), ev("case.asked", "T. Vogel", "c_a", { text: "Line 2 too?" }, 12)], DAY)))).toEqual({ kind: "back", by: "T. Vogel", day: 12, text: "Line 2 too?" });
    expect(raiserBox(kase(stateOf([raised(), no], DAY)))).toMatchObject({ kind: "no", by: "T. Vogel", reason: "The budget is spent.", changeIf: "Next year" });
    expect(raiserBox(kase(stateOf([raised(), no, ev("case.reopened", "J. Schmidt", "c_a", { why: "resent" }, 16)], DAY)))).toBeNull();
  });
});

describe("RAISER stage line", () => {
  it("a step waiting is its own stage between the desk and the decision", () => {
    const c = kase(stateOf([raised(), step("st_f", { stepKind: "approval", toUserId: "u_hs", to: "H. Sander", amountEur: 8000 })], DAY));
    const s = overviewSteps(c, f, true);
    expect(s.map((x) => [x.label, x.tone])).toEqual([["Raised", "done"], ["AI check", "done"], ["Team lead", "done"], ["Funding", "now"], ["Decision", "todo"]]);
    expect(s[3].sub).toBe("Waiting for H. Sander");
  });
  it("a yes that opened a project ends in Project, five stages: being set up, then started (Kevin, 7 Dec 2026)", () => {
    const steps = [raised(), step("st_f", { stepKind: "approval", toUserId: "u_hs", to: "H. Sander", amountEur: 8000 }), ev("case.step.answered", "H. Sander", "c_a", { stepId: "st_f", stepAnswer: "yes" }, 13), ev("case.decided", "T. Vogel", "c_a", { answer: "yes", projectId: "p_x", lead: "T. Vogel", leadUserId: "u_tv", title: "Shorter changeover" }, 14)];
    const c = kase(stateOf(steps, DAY));
    const s = overviewSteps(c, f, true);
    expect(s.map((x) => x.label)).toEqual(["Raised", "AI check", "Team lead", "Steps", "Project"]);
    expect(s[4].sub).toBe("Being set up");
    expect(overviewSteps(c, f, true, "en", 16)[4].sub).toBe("Started day 16");
  });
  it("a no reads Not taken on and the rest is not reached", () => {
    const s = overviewSteps(kase(stateOf([raised(), no], DAY)), f, true);
    expect([s[2].label, s[2].tone]).toEqual(["Not taken on", "off"]);
    expect(s.slice(3).every((x) => x.tone === "todo" && x.sub === "Not reached")).toBe(true);
  });
});
