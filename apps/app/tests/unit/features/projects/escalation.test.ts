// Who a late project goes to, kind by kind, on projects written by hand: the desk above the lead without a company calendar,
// and with one the latest clock.due fact that still stands. And when a lead's ask for help stops waiting.
import { describe, expect, it } from "vitest";
import type { SeatRow } from "@/features/auth/identity";
import type { CaseEvent, CaseEventType, EventPayload } from "@/features/cases/events";
import type { Route } from "@/features/company/types";
import { deskAbove, escalationOf, type DeskAbove } from "@/features/projects/escalation";
import type { DraftFacts } from "@/features/projects/handlers/shared";
import { finishHelpAsks } from "@/features/projects/help-asks";
import { newBook, seedProject } from "@/features/projects/reduce";
import type { HelpAsk, ReducedProject, Step } from "@/features/projects/types";

const seats: SeatRow[] = [
  { id: "seat_owner", roleId: "role_owner", label: "T. Vogel", userId: "u_owner", sort: 0 },
  { id: "seat_head", roleId: "role_head", label: "K. Head", userId: "u_head", sort: 1 },
];
const desk: DeskAbove = { to: "T. Vogel", toSeatId: "seat_owner", toRoleId: "role_owner" };

function project(over: Partial<ReducedProject>): ReducedProject {
  const book = newBook();
  seedProject(book, { id: "p", title: "P", sources: [], authors: [], lead: "L. Brandt", leadUserId: "u_lead", openedDay: 0, openedBy: "x" });
  return Object.assign(book.byId.p, over);
}
let n = 0;
const ev = (type: CaseEventType, payload: EventPayload = {}, day = 0, actorUserId: string | null = null): CaseEvent =>
  ({ id: "e" + n++, ts: 0, type, actor: "x", actorUserId, target: "p", payload, day });
const due = (kind: "draft" | "start" | "measure", payload: EventPayload = {}) =>
  ev("clock.due", { kind, dueDay: 10, toRoleHolderId: "seat_head", ...payload });
const toHead = { to: "K. Head", toSeatId: "seat_head", toRoleId: "role_head", from: "L. Brandt" };

describe("the desk above the lead", () => {
  const route = { owner: { name: "T. Vogel" }, deputy: "H. Sander", ownerSeatId: "seat_owner", ownerRoleId: "role_owner" } as Route;

  it("is the owner's, or the deputy's when the lead sits on the owner seat; a route without ids gives none", () => {
    expect(deskAbove(project({}), route, seats)).toEqual(desk);
    expect(deskAbove(project({ leadUserId: "u_owner" }), route, seats)).toEqual({ to: "H. Sander", toSeatId: null, toRoleId: null });
    expect(deskAbove(project({}), { ...route, ownerSeatId: undefined, ownerRoleId: undefined }, seats)).toEqual({ to: "T. Vogel", toSeatId: null, toRoleId: null });
  });
  it("is nobody's without a route, and a lead without an id is never taken for the owner", () => {
    expect(deskAbove(project({}), null, seats)).toEqual({ to: null, toSeatId: null, toRoleId: null });
    expect(deskAbove(project({ leadUserId: null }), { ...route, ownerSeatId: "seat_gone" }, seats).to).toBe("T. Vogel");
  });
});

describe("without a company calendar", () => {
  const draft = { movedAt: -1, reassignedAt: -1 } as DraftFacts;
  const at = (p: ReducedProject, d: DraftFacts | null = null, to = desk) => escalationOf(p, { seats, workdays: false, desk: to, draft: d });

  it("the desk above has it from the day after the due day, for a draft, a start or a measure", () => {
    const late = { overdue: true, dueDay: 5 };
    expect(at(project(late))).toEqual({ ...desk, from: "L. Brandt", day: 6, live: true, what: "start" });
    expect(at(project(late), draft)?.what).toBe("draft");
    expect(at(project({ ...late, status: "measuring" }))?.what).toBe("measure");
  });
  it("counts as live from day 0 on", () => {
    expect([-3, -2, -1, 0].map((dueDay) => at(project({ overdue: true, dueDay }))?.live)).toEqual([false, false, true, true]);
  });
  it("is null while nothing is late, and when nobody is above", () => {
    expect(at(project({ overdue: false, dueDay: 5 }))).toBeNull();
    expect(at(project({ overdue: true, dueDay: 5 }), null, { to: null, toSeatId: null, toRoleId: null })).toBeNull();
  });
});

describe("with a company calendar", () => {
  const at = (p: ReducedProject, draft: Partial<DraftFacts> | null = null) =>
    escalationOf(p, { seats, workdays: true, desk, draft: draft && ({ movedAt: -1, reassignedAt: -1, ...draft } as DraftFacts) });

  it("a draft goes to the seat of its latest fact since the lead last changed, for the lead now", () => {
    expect(at(project({ history: [due("draft")] }), {})).toEqual({ ...toHead, day: 11, live: true, what: "draft" });
    expect(at(project({ history: [due("draft", { userId: "u_lead" })] }), {})).not.toBeNull();
    expect(at(project({ history: [due("draft", { userId: "u_before" })] }), {})).toBeNull();
    expect(at(project({ history: [due("draft")] }), { reassignedAt: 0 })).toBeNull();
    expect(at(project({ history: [due("draft")], leadState: "pending" }), {})).toBeNull();
    expect(at(project({ history: [due("draft")], waitsForApproval: true }), {})).toBeNull();
    expect(at(project({ history: [due("start")] }), {})).toBeNull();
  });
  it("a draft whose start day moved after the fact is no longer live", () => {
    const history = [due("draft"), ev("project.commented")];
    expect(at(project({ history }), { movedAt: 1 })?.live).toBe(false);
    expect(at(project({ history }), { movedAt: 0 })?.live).toBe(false);
  });
  it("a fact without a day falls back to the project's due day", () => {
    expect(at(project({ history: [due("draft", { dueDay: undefined })], dueDay: 7 }), {})?.day).toBe(8);
    expect(at(project({ history: [due("draft", { dueDay: undefined })] }), {})?.day).toBe(1);
  });
  it("a late start needs a start fact with a known seat", () => {
    expect(at(project({ history: [due("start")] }))).toEqual({ ...toHead, day: 11, live: true, what: "start" });
    expect(at(project({ history: [due("start", { toRoleHolderId: "seat_gone" })] }))).toBeNull();
    expect(at(project({ history: [due("measure", { check: 30 })] }))).toBeNull();
  });
  it("a late measure stands while its own check is owed", () => {
    const checks = [{ check: 30, measured: true }, { check: 90, measured: false }].map((c) => ({ ...c, opensDay: 0, dueDay: 0, late: false }));
    const measuring = (check: number) => at(project({ status: "measuring", checks, history: [due("measure", { check })] }));
    expect(measuring(90)).toEqual({ ...toHead, day: 11, live: true, what: "measure" });
    expect(measuring(30)).toBeNull();
  });
  it("a project that is done and measured escalates nothing", () => {
    expect(at(project({ status: "measured", history: [due("start"), due("measure", { check: 30 })] }))).toBeNull();
  });
});

describe("a lead's ask for help", () => {
  const step = (over: Partial<Step>): Step => ({ id: "s1", column: "doing", ...over }) as Step;
  /** The day the ask stopped waiting, on day 20. */
  const answered = (over: Partial<ReducedProject>, ask: Partial<HelpAsk> = {}) => {
    const helpAsks: HelpAsk[] = [{ id: "ask", stepId: "s1", text: "", day: 3, byUserId: "u_lead", toUserId: null, toRoleId: null, answeredDay: null, ...ask }];
    const p = project({ status: "running", steps: [step({})], helpAsks, ...over });
    finishHelpAsks(p, "role_head", seats, 20);
    return p.helpAsks[0].answeredDay;
  };
  const asked = { ...ev("project.help.asked", { stepId: "s1" }, 3), id: "ask" };
  const comment = (day: number, by: string) => ev("project.commented", {}, day, by);

  it("is answered by the next comment of a holder of the role, or of the sponsor it went to", () => {
    expect(answered({ history: [asked, comment(5, "u_owner")] })).toBeNull();
    expect(answered({ history: [comment(2, "u_head"), asked, comment(5, "u_head"), comment(6, "u_head")] })).toBe(5);
    expect(answered({ history: [asked, comment(5, "u_head"), comment(7, "u_owner")] }, { toUserId: "u_owner" })).toBe(7);
  });
  it("stops waiting when its step is done, dropped or removed", () => {
    expect(answered({ steps: [step({ column: "done", doneDay: 8 })] })).toBe(8);
    expect(answered({ steps: [step({ column: "done", doneDay: null })] })).toBe(20);
    expect(answered({ steps: [step({ dropped: { day: 9 } as Step["dropped"] })] })).toBe(9);
    const edits = [ev("project.step.edited", { stepId: "s2", removed: true }, 5), ev("project.step.edited", { stepId: "s1" }, 6)];
    expect(answered({ steps: [], history: edits })).toBe(20);
    expect(answered({ steps: [], history: [...edits, ev("project.step.edited", { stepId: "s1", removed: true }, 7)] })).toBe(7);
  });
  it("stops waiting when the project no longer runs, on the day it was stopped, done or recognised", () => {
    const stopped = { day: 11, by: "x", why: "y" };
    const reward = { day: 13 } as ReducedProject["reward"];
    expect(answered({ status: "stopped", stopped, doneDay: 12, reward })).toBe(11);
    expect(answered({ status: "recognised", doneDay: 12, reward })).toBe(12);
    expect(answered({ status: "recognised", reward })).toBe(13);
    expect(answered({ status: "planning" })).toBe(20);
  });
});
