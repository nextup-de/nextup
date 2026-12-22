// The company's rules add their approvals as steps before the desk's yes, and a step nobody answered is reminded once (Kevin, 30 Nov 2026,
// nextup#1046; features/cases/rule-steps.ts, features/clock/kinds/approval.ts kinds "rule" and "step").
import { describe, expect, it } from "vitest";
import { EMPTY_APPROVAL_CONFIG } from "@/features/approvals/types";
import { meFor } from "@/features/auth/identity";
import type { CaseEvent, EventLog, EventPayload } from "@/features/cases/events";
import { mayAppend, type Actor } from "@/features/cases/permissions";
import { reduce, type ReduceSeed, type State } from "@/features/cases/reducer";
import { missingRuleApprovals, onStepsWay } from "@/features/cases/rule-steps";
import { STEP_REMIND_DAYS } from "@/features/cases/steps";
import { CLOCK_ACTOR } from "@/features/clock/actor";
import { approvalDues } from "@/features/clock/kinds/approval";
import { ev, raised, SEATS, SEED } from "@/features/projects/project-fixture";
import { writeApprovalDue } from "@/server/scheduler/writers/approval";

// The company's rule: every idea needs the deputy role's approval (H. Sander). T. Vogel holds the desk of J. Schmidt's idea c_a.
const RULED: ReduceSeed = {
  ...SEED,
  roles: [
    { id: "role_owner", orgUnitId: "u1", reportsToId: null, title: "Owner" },
    { id: "role_deputy", orgUnitId: "u1", reportsToId: "role_owner", title: "Deputy" },
    { id: "role_lead", orgUnitId: "u1", reportsToId: "role_owner", title: "Lead" },
    { id: "role_prod", orgUnitId: "u1", reportsToId: "role_owner", title: "Production" },
  ],
  approvals: { ...EMPTY_APPROVAL_CONFIG, rules: [{ id: "rule1", kind: "role", roleId: "role_deputy", routeKey: null, minEur: null }] },
};
const DAY = 20;
const stateOf = (events: CaseEvent[], day = DAY): State => reduce(RULED, { events, day } as EventLog);
const kase = (s: State) => s.cases.find((c) => c.id === "c_a")!;
const DESK: Actor = { role: "leader", name: "T. Vogel", handle: null, userId: "u_tv", me: meFor("u_tv", SEATS) };
const ask = (type: string, payload: EventPayload, s: State, who: Actor = DESK) => mayAppend(who, { type, target: "c_a", payload }, s);
const clockStep = (day = 12): CaseEvent => ({ ...ev("case.step.added", CLOCK_ACTOR, "c_a", { stepKind: "approval", toUserId: "u_hs", to: "H. Sander" }, day), id: "st_rule" });
const yes: EventPayload = { answer: "yes" };

describe("STEPS the rules' approvals", () => {
  it("names the person the rule asks, never the desk or the raiser, until a step of the round asks them", () => {
    const s = stateOf([raised()]);
    expect(onStepsWay(kase(s))).toBe(true);
    expect(missingRuleApprovals(kase(s), s).map((a) => a.userId)).toEqual(["u_hs"]);
    expect(missingRuleApprovals(kase(stateOf([raised(), clockStep()])), s)).toEqual([]);
  });

  it("the yes waits for them; 'Yes, if approved' is the old way and refused", () => {
    const s = stateOf([raised()]);
    expect(ask("case.decided", yes, s)).toMatchObject({ ok: false, error: expect.stringContaining("rules ask for approvals") });
    expect(ask("case.provisional", { answer: "yes", approvals: [] }, s)).toMatchObject({ ok: false, error: expect.stringContaining("your yes comes last") });
    const answered = stateOf([raised(), clockStep(), ev("case.step.answered", "H. Sander", "c_a", { stepId: "st_rule", stepAnswer: "yes" }, 13)]);
    expect(ask("case.decided", yes, answered)).toEqual({ ok: true });
  });

  it("a rule's approval stays: the desk does not remove it, whoever added it", () => {
    const byClock = stateOf([raised(), clockStep()]);
    expect(kase(byClock).steps[0].byRule).toBe(true);
    expect(ask("case.step.removed", { stepId: "st_rule" }, byClock).ok).toBe(false);
    const byHand = stateOf([raised(), { ...ev("case.step.added", "T. Vogel", "c_a", { stepKind: "approval", toUserId: "u_hs", to: "H. Sander" }, 12), id: "st_hand" }]);
    expect(ask("case.step.removed", { stepId: "st_hand" }, byHand).ok).toBe(false);
  });

  it("the desk's own approvals leave room for the rules' ones within three", () => {
    const two = stateOf([raised(), ...["u_lb", "u_ci"].map((u, i) => ({ ...ev("case.step.added", "T. Vogel", "c_a", { stepKind: "approval", toUserId: u, to: u }, 12), id: `st_${i}` }))]);
    // Two of the desk's, one owed to the rule: a third by hand would push the rule's out.
    expect(ask("case.step.added", { stepKind: "approval", toUserId: "u_xx_seat", to: "X" }, two).ok).toBe(false);
    expect(ask("case.step.added", { stepKind: "approval", toUserId: "u_hs", to: "H. Sander" }, two)).toEqual({ ok: true });
  });
});

describe("STEPS on the clock", () => {
  it("the clock adds a rule's approval once per round, and the writer turns it into the step", () => {
    const s = stateOf([raised()]);
    const dues = approvalDues(s, DAY, () => null).filter((d) => d.kind === "rule");
    expect(dues).toHaveLength(1);
    expect(dues[0]).toMatchObject({ target: "c_a", userId: "u_hs", stepId: "rule:0:u_hs" });
    expect(writeApprovalDue(dues[0], { state: s, today: DAY, companyId: "co" })).toEqual({ type: "case.step.added", payload: { stepKind: "approval", toUserId: "u_hs", to: "H. Sander" } });
    expect(approvalDues(stateOf([raised(), clockStep()]), DAY, () => null).filter((d) => d.kind === "rule")).toEqual([]);
  });

  it("reminds a step's person once, STEP_REMIND_DAYS after it was asked, and not after an answer", () => {
    const check = { ...ev("case.step.added", "T. Vogel", "c_a", { stepKind: "check", title: "Which line?", toUserId: "u_ci", to: "C. Ilg" }, 12), id: "st_check" };
    const before = stateOf([raised(), clockStep(), check], 12 + STEP_REMIND_DAYS - 1);
    expect(approvalDues(before, 12 + STEP_REMIND_DAYS - 1, () => null).filter((d) => d.kind === "step")).toEqual([]);
    const due = 12 + STEP_REMIND_DAYS;
    const dues = approvalDues(stateOf([raised(), clockStep(), check], due), due, () => null).filter((d) => d.kind === "step");
    expect(dues.map((d) => [d.stepId, d.userId, d.dueDay])).toEqual([["st_rule", "u_hs", due], ["st_check", "u_ci", due]]);
    // The fact the scheduler stores marks the step reminded, and nothing falls due for it again.
    const fact: CaseEvent = { ...ev("clock.due", CLOCK_ACTOR, "c_a", { kind: "step", dueDay: due, check: 1, stepId: "st_check", userId: "u_ci" }, due), id: "f1" };
    const after = stateOf([raised(), clockStep(), check, fact], due + 1);
    expect(kase(after).steps.find((x) => x.id === "st_check")!.reminded).toEqual([due]);
    expect(approvalDues(after, due + 1, () => null).filter((d) => d.kind === "step").map((d) => d.stepId)).toEqual(["st_rule"]);
    const answered = stateOf([raised(), clockStep(), check, ev("case.step.answered", "C. Ilg", "c_a", { stepId: "st_check", stepAnswer: "done" }, 13)], due);
    expect(approvalDues(answered, due, () => null).filter((d) => d.kind === "step").map((d) => d.stepId)).toEqual(["st_rule"]);
  });
});
