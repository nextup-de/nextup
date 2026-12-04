// The steps before the desk's yes (Kevin, 30 Nov 2026, nextup#1046; features/cases/steps.ts): the reducer, who may, and the way
// from steps to the yes, to a reject and to sending a rejected idea again.
import { describe, expect, it } from "vitest";
import { meFor } from "@/features/auth/identity";
import type { CaseEvent, EventPayload } from "@/features/cases/events";
import { mayAppend, type Actor } from "@/features/cases/permissions";
import type { State } from "@/features/cases/reducer";
import { APPROVAL_STEPS_MAX, currentSteps, yesBlockedBy } from "@/features/cases/steps";
import { accessKeys } from "@/features/cases/visibility";
import { ev, raised, SEATS, stateOf } from "@/features/projects/project-fixture";

// T. Vogel holds the desk of J. Schmidt's idea c_a; H. Sander and L. Brandt hold seats, C. Ilg too.
const DAY = 20;
const REASON = "The budget for this year is already spent on the new line.";
const person = (name: string, userId: string, role: Actor["role"] = "leader"): Actor => ({ role, name, handle: null, userId, me: meFor(userId, SEATS) });
const DESK = person("T. Vogel", "u_tv");
const RAISER = person("J. Schmidt", "u_js", "member");
const SANDER = person("H. Sander", "u_hs");
const ILG = person("C. Ilg", "u_ci", "member");
const OUTSIDER = person("X. Other", "u_xx", "member");
const MANAGER = person("M. Manager", "u_mg", "manager");

const step = (id: string, payload: EventPayload, actor = "T. Vogel", day = 12): CaseEvent => ({ ...ev("case.step.added", actor, "c_a", payload, day), id });
const CHECK = step("st_check", { stepKind: "check", title: "Which line?", toUserId: "u_ci", to: "C. Ilg" });
const APPROVAL = step("st_appr", { stepKind: "approval", toUserId: "u_hs", to: "H. Sander", amountEur: 8000 });
const answer = (stepId: string, by: string, stepAnswer: "yes" | "no" | "done", text?: string, day = 13) =>
  ev("case.step.answered", by, "c_a", { stepId, stepAnswer, ...(text ? { text } : {}) }, day);
const kase = (s: State) => s.cases.find((c) => c.id === "c_a")!;
const ask = (who: Actor, type: string, payload: EventPayload, s: State) => mayAppend(who, { type, target: "c_a", payload }, s);
const ok = { ok: true };

describe("STEPS reducer", () => {
  it("adds steps to the current round with their person, amount and end day", () => {
    const trial = step("st_trial", { stepKind: "trial", title: "One week on line 3", toUserId: "u_ci", to: "C. Ilg", endDay: 18 });
    const c = kase(stateOf([raised(), CHECK, APPROVAL, trial], DAY));
    expect(c.steps.map((s) => [s.id, s.kind, s.toUserId, s.round])).toEqual([["st_check", "check", "u_ci", 0], ["st_appr", "approval", "u_hs", 0], ["st_trial", "trial", "u_ci", 0]]);
    expect(c.steps[1].amountEur).toBe(8000);
    expect(c.steps[2].endDay).toBe(18);
    expect(c.status).toBe("open"); // a step does not take the idea off the desk
  });

  it("an approval may change its answer; any other step is done once; a reminder only while open; a no-approval is not removed", () => {
    let c = kase(stateOf([raised(), CHECK, APPROVAL, answer("st_appr", "H. Sander", "no", "Too expensive"), answer("st_appr", "H. Sander", "yes", "", 14)], DAY));
    expect(c.steps[1].answer?.answer).toBe("yes");
    expect(c.steps[1].answers.map((a) => a.answer)).toEqual(["no", "yes"]);
    c = kase(stateOf([raised(), CHECK, answer("st_check", "C. Ilg", "done", "Line 3"), answer("st_check", "C. Ilg", "done", "Line 4", 14)], DAY));
    expect(c.steps[0].answer?.text).toBe("Line 3");
    c = kase(stateOf([raised(), CHECK, ev("case.step.reminded", "T. Vogel", "c_a", { stepId: "st_check" }, 15), answer("st_check", "C. Ilg", "done"), ev("case.step.reminded", "T. Vogel", "c_a", { stepId: "st_check" }, 16)], DAY));
    expect(c.steps[0].reminded).toEqual([15]);
    c = kase(stateOf([raised(), APPROVAL, answer("st_appr", "H. Sander", "no", "Too expensive"), ev("case.step.removed", "T. Vogel", "c_a", { stepId: "st_appr" }, 14)], DAY));
    expect(c.steps[0].removed).toBeNull();
  });

  it("the yes waits for every step of the round and for no approval saying no", () => {
    const yes = (day: number) => ev("case.decided", "T. Vogel", "c_a", { answer: "yes" }, day);
    expect(kase(stateOf([raised(), CHECK, yes(14)], DAY)).decided).toBeNull();
    expect(yesBlockedBy(kase(stateOf([raised(), CHECK], DAY)))).toBe("open");
    expect(yesBlockedBy(kase(stateOf([raised(), APPROVAL, answer("st_appr", "H. Sander", "no", "No")], DAY)))).toBe("no");
    const removed = ev("case.step.removed", "T. Vogel", "c_a", { stepId: "st_check" }, 13);
    expect(kase(stateOf([raised(), CHECK, removed, yes(14)], DAY)).decided?.answer).toBe("yes");
    expect(kase(stateOf([raised(), CHECK, answer("st_check", "C. Ilg", "done", "Line 3"), yes(14)], DAY)).decided?.answer).toBe("yes");
    // with no steps at all the desk says yes as before
    expect(kase(stateOf([raised(), yes(14)], DAY)).decided?.answer).toBe("yes");
  });

  it("a reject is not final: the raiser changes the idea and sends it again; the old steps stay as history and no longer count", () => {
    const no = ev("case.decided", "T. Vogel", "c_a", { answer: "no", reason: REASON, changeIf: "A cheaper way" }, 14);
    const revised = ev("case.revised", "J. Schmidt", "c_a", { body: "A cheaper way" }, 15);
    const resent = ev("case.reopened", "J. Schmidt", "c_a", { why: "resent" }, 16);
    const c = kase(stateOf([raised(), CHECK, APPROVAL, answer("st_appr", "H. Sander", "no", "No"), no, revised, resent], DAY));
    expect(c.status).toBe("open");
    expect(c.decided).toBeNull();
    expect(c.body).toBe("A cheaper way");
    expect(c.assigneeSeatId).toBe("seat_tv"); // back to the desk that judged it
    expect(c.steps).toHaveLength(2);
    expect(currentSteps(c)).toEqual([]);
    expect(yesBlockedBy(c)).toBeNull();
    // Only the raiser sends it again.
    const other = kase(stateOf([raised(), no, ev("case.reopened", "T. Vogel", "c_a", { why: "resent" }, 16)], DAY));
    expect(other.status).toBe("decided");
  });

  it("the person a step asks may open the idea, unless it was removed", () => {
    const s = stateOf([raised(), CHECK, APPROVAL, ev("case.step.removed", "T. Vogel", "c_a", { stepId: "st_check" }, 13)], DAY);
    const keys = accessKeys(kase(s), { seats: s.seats, roles: [], projects: s.projects });
    expect(keys).toContain("u:u_hs");
    expect(keys).not.toContain("u:u_ci");
  });
});

describe("STEPS who may", () => {
  const s = stateOf([raised(), CHECK, APPROVAL], DAY);

  it("the desk and managers add steps; nobody else", () => {
    const own: EventPayload = { stepKind: "own", title: "Read the old audit" };
    expect(ask(DESK, "case.step.added", own, s)).toEqual(ok);
    expect(ask(MANAGER, "case.step.added", own, s)).toEqual(ok);
    for (const who of [RAISER, SANDER, ILG, OUTSIDER]) expect(ask(who, "case.step.added", own, s).ok, who.name).toBe(false);
  });

  it("checks what each kind needs", () => {
    const add = (payload: EventPayload) => ask(DESK, "case.step.added", payload, s).ok;
    expect(add({ stepKind: "ask", toUserId: "u_js", title: "Which shift?" })).toBe(true);
    expect(add({ stepKind: "ask", toUserId: "u_ci" })).toBe(false); // a question goes to the raiser
    expect(add({ stepKind: "check", toUserId: "u_ci" })).toBe(true);
    expect(add({ stepKind: "check" })).toBe(false);
    expect(add({ stepKind: "own" })).toBe(false); // an own step needs its name
    expect(add({ stepKind: "own", title: "x".repeat(201) })).toBe(false);
    expect(add({ stepKind: "trial", title: "A week", toUserId: "u_ci", endDay: DAY + 5 })).toBe(true);
    expect(add({ stepKind: "trial", title: "A week", toUserId: "u_ci", endDay: DAY })).toBe(false);
    expect(add({ stepKind: "trial", toUserId: "u_ci", endDay: DAY + 5 })).toBe(false);
    expect(add({ stepKind: "approval", toUserId: "u_lb", amountEur: 12_000 })).toBe(true);
    expect(add({ stepKind: "approval", toUserId: "u_lb", amountEur: -1 })).toBe(false);
    expect(add({ stepKind: "approval", toUserId: "u_js" })).toBe(false); // never the raiser
    expect(add({ stepKind: "approval", toUserId: "u_tv" })).toBe(false); // never the desk itself
    expect(add({ stepKind: "approval", toUserId: "u_xx" })).toBe(false); // someone who holds a seat
    expect(add({ stepKind: "vote" as never })).toBe(false);
  });

  it("at most three approvals a round; other kinds are not counted", () => {
    const three = stateOf([raised(), APPROVAL, step("st_a2", { stepKind: "approval", toUserId: "u_lb" }), step("st_a3", { stepKind: "approval", toUserId: "u_ci" })], DAY);
    expect(ask(DESK, "case.step.added", { stepKind: "approval", toUserId: "u_hs" }, three).ok).toBe(false);
    expect(ask(DESK, "case.step.added", { stepKind: "check", toUserId: "u_hs" }, three)).toEqual(ok);
    expect(APPROVAL_STEPS_MAX).toBe(3);
  });

  it("only the step's person answers it; an approval needs a reason to say no", () => {
    expect(ask(ILG, "case.step.answered", { stepId: "st_check", stepAnswer: "done", text: "Line 3" }, s)).toEqual(ok);
    expect(ask(DESK, "case.step.answered", { stepId: "st_check", stepAnswer: "done" }, s).ok).toBe(false);
    expect(ask(ILG, "case.step.answered", { stepId: "st_check", stepAnswer: "yes" }, s).ok).toBe(false);
    expect(ask(SANDER, "case.step.answered", { stepId: "st_appr", stepAnswer: "yes" }, s)).toEqual(ok);
    expect(ask(SANDER, "case.step.answered", { stepId: "st_appr", stepAnswer: "no" }, s).ok).toBe(false);
    expect(ask(SANDER, "case.step.answered", { stepId: "st_appr", stepAnswer: "no", text: "Too expensive" }, s)).toEqual(ok);
    expect(ask(SANDER, "case.step.answered", { stepId: "nope", stepAnswer: "yes" }, s).ok).toBe(false);
  });

  it("the desk reminds once a day and removes; an approval that said no stays", () => {
    expect(ask(DESK, "case.step.reminded", { stepId: "st_check" }, s)).toEqual(ok);
    expect(ask(OUTSIDER, "case.step.reminded", { stepId: "st_check" }, s).ok).toBe(false);
    const today = stateOf([raised(), CHECK, ev("case.step.reminded", "T. Vogel", "c_a", { stepId: "st_check" }, DAY)], DAY);
    expect(ask(DESK, "case.step.reminded", { stepId: "st_check" }, today).ok).toBe(false);
    expect(ask(DESK, "case.step.removed", { stepId: "st_check" }, s)).toEqual(ok);
    const said = stateOf([raised(), APPROVAL, answer("st_appr", "H. Sander", "no", "Too expensive")], DAY);
    expect(ask(DESK, "case.step.removed", { stepId: "st_appr" }, said).ok).toBe(false);
  });

  it("the yes is refused while a step is open or an approval says no, also as 'Yes, if approved'", () => {
    expect(ask(DESK, "case.decided", { answer: "yes" }, s).ok).toBe(false);
    const said = stateOf([raised(), APPROVAL, answer("st_appr", "H. Sander", "no", "Too expensive")], DAY);
    expect(ask(DESK, "case.decided", { answer: "yes" }, said).ok).toBe(false);
    const done = stateOf([raised(), CHECK, APPROVAL, answer("st_check", "C. Ilg", "done", "Line 3"), answer("st_appr", "H. Sander", "yes")], DAY);
    expect(ask(DESK, "case.decided", { answer: "yes" }, done)).toEqual(ok);
    // A reject is always possible.
    expect(ask(DESK, "case.decided", { answer: "no", reason: REASON, changeIf: "A cheaper way" }, s)).toEqual(ok);
  });

  it("no steps on a decided idea; the raiser revises a rejected idea and sends it again, nobody else", () => {
    const no = stateOf([raised(), CHECK, ev("case.decided", "T. Vogel", "c_a", { answer: "no", reason: REASON, changeIf: "A cheaper way" }, 14)], DAY);
    expect(ask(DESK, "case.step.added", { stepKind: "own", title: "More" }, no).ok).toBe(false);
    expect(ask(ILG, "case.step.answered", { stepId: "st_check", stepAnswer: "done" }, no).ok).toBe(false);
    expect(ask(RAISER, "case.revised", { body: "A cheaper way" }, no)).toEqual(ok);
    expect(ask(RAISER, "case.reopened", { why: "resent" }, no)).toEqual(ok);
    for (const who of [DESK, MANAGER, ILG]) expect(ask(who, "case.reopened", { why: "resent" }, no).ok, who.name).toBe(false);
    expect(ask(RAISER, "case.reopened", { why: "resent" }, s).ok).toBe(false); // not rejected
  });

  it("a step's own chat names a step of this idea", () => {
    expect(ask(ILG, "case.commented", { text: "Line 3 or 4?", stepId: "st_check" }, s)).toEqual(ok);
    expect(ask(ILG, "case.commented", { text: "Line 3 or 4?", stepId: "st_none" }, s).ok).toBe(false);
  });
});
