// What a person may not write although no button offers it: a decision that is neither yes nor no, and a step moved in a closed
// project. And the language of a refusal: the reader's, for a project event too.
import { describe, expect, it } from "vitest";
import { meFor, type SeatRow } from "@/features/auth/identity";
import type { CaseEvent, CaseEventType, EventPayload } from "@/features/cases/events";
import { mayAppend, mayWrite, type Actor } from "@/features/cases/permissions";
import { reduce, type ReduceSeed, type State } from "@/features/cases/reducer";
import { PROBLEMS, PROMISE_DAYS, ROUTES } from "@/features/demo/seed";
import type { Locale } from "@/i18n/locales";

const SEATS: SeatRow[] = [
  { id: "s_desk", roleId: "role_owner", label: "Desk", userId: "u_desk", sort: 1 },
  { id: "s_lead", roleId: "role_member", label: "Lead", userId: "u_lead", sort: 2 },
];
const SEED: ReduceSeed = {
  cases: [], ideas: [], problems: PROBLEMS, promiseDays: PROMISE_DAYS, seats: SEATS,
  routes: ROUTES.map((r) => (r.id === "r1" ? { ...r, ownerRoleId: "role_owner", ownerSeatId: "s_desk" } : r)),
};
let n = 0;
const ev = (type: CaseEventType, by: string, target: string, payload: EventPayload = {}): CaseEvent =>
  ({ id: "rf" + n++, ts: 0, type, actor: by, actorUserId: by, target, payload, day: 0 });
const raised = ev("case.raised", "u_raiser", "c_1", { kind: "idea", title: "Idea", body: "text", routeId: "r1", assignee: "Desk", toSeatId: "s_desk" });
const yes = ev("case.decided", "u_desk", "c_1", { answer: "yes", projectId: "p_1", lead: "Lead", leadUserId: "u_lead", title: "Cart" });
const step = ev("project.step.added", "u_lead", "p_1", { stepId: "s1", text: "Build one", to: "next" });
const world = (...events: CaseEvent[]): State => reduce(SEED, { events, day: 2 });
const actor = (userId: string, role: Actor["role"]): Actor => ({ role, userId, me: meFor(userId, SEATS), name: userId, handle: null });

describe("a decision says yes or no", () => {
  const decide = (payload: Record<string, unknown>, who = actor("u_mgr", "manager")) =>
    mayAppend(who, { type: "case.decided", target: "c_1", payload }, world(raised), "en");

  it("a yes is taken, from the desk and from a manager", () => {
    expect(decide({ answer: "yes" })).toEqual({ ok: true });
    expect(decide({ answer: "yes" }, actor("u_desk", "leader"))).toEqual({ ok: true });
  });

  it.each([[{ answer: "maybe" }], [{ answer: "YES" }], [{ answer: null }], [{ answer: true }], [{}]])("%j is refused, not stored as a yes", (payload) => {
    expect(decide(payload)).toEqual({ ok: false, error: "A decision is a yes or a no." });
  });

  it("an old event without an answer still reads as the yes it was", () => {
    expect(world(raised, ev("case.decided", "u_desk", "c_1", {})).cases.find((c) => c.id === "c_1")?.decided?.answer).toBe("yes");
  });
});

describe("a closed project", () => {
  const move = (state: State, locale: Locale = "en") =>
    mayWrite(actor("u_lead", "leader"), { type: "project.step.moved", target: "p_1", payload: { stepId: "s1", to: "doing" } }, state, locale);

  it("the lead moves a step while it is open, and not once it was stopped or recognised", () => {
    expect(move(world(raised, yes, step))).toEqual({ ok: true });
    expect(move(world(raised, yes, step, ev("project.stopped", "u_lead", "p_1", { why: "No budget" })))).toEqual({ ok: false, error: "This project is closed." });
    const recognised = world(raised, yes, step);
    recognised.projects[0].status = "recognised";
    expect(move(recognised)).toEqual({ ok: false, error: "This project is closed." });
  });

  it("the refusal is in the reader's language", () => {
    const stopped = world(raised, yes, step, ev("project.stopped", "u_lead", "p_1", { why: "No budget" }));
    expect(move(stopped, "de")).toEqual({ ok: false, error: "Dieses Projekt ist abgeschlossen." });
  });
});
