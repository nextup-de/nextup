// Who has a task on a private idea without being able to open it (closedTo), and that a manager is not among them. The way through the server
// is tests/db/closed-to-the-actor.test.ts.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { EMPTY_APPROVAL_CONFIG, type CaseReview } from "@/features/approvals/types";
import { meFor, type SeatRow } from "@/features/auth/identity";
import { closedTo, mayWrite, type Actor } from "@/features/cases/permissions";
import type { ReducedCase, State } from "@/features/cases/reducer";
import { LOOP_DEFAULTS } from "@/features/loop/rules";

const ROLES = ["desk", "quality", "triage", "fallback", "deputy", "plant"];
const SEATS: SeatRow[] = ROLES.map((r, sort) => ({ id: "s_" + r, roleId: r, label: r, userId: "u_" + r, sort }));
const actor = (userId: string, role: Actor["role"] = "leader"): Actor => ({ role, name: userId, handle: null, userId, me: meFor(userId, SEATS) });
const manager = actor("u_plant", "manager");

const kase = (over: Partial<ReducedCase> = {}, visibility = "private"): ReducedCase => ({
  id: "c1", fromUserId: "u_raiser", assigneeSeatId: "s_desk", assigneeRoleId: "desk", routeId: "r1", status: "open", decided: null, withdrawn: null, merged: null,
  discussion: null, appeal: null, review: null, cost: null, approvals: null, approvalRuns: [], steps: [], reopens: [], handed: [], passes: 0, escalated: null,
  history: [{ id: "e1", type: "case.raised", payload: { visibility } }], ...over,
} as unknown as ReducedCase);
const world = (c: ReducedCase, projects: unknown[] = []): State => ({
  day: 10, cases: [c], ideas: [], projects, seats: SEATS, routes: [{ id: "r1", ownerSeatId: "s_desk", ownerRoleId: "desk", deputySeatId: "s_deputy", deputyRoleId: "deputy" }],
  rules: LOOP_DEFAULTS, approvals: { ...EMPTY_APPROVAL_CONFIG, review: { on: true, roleId: "quality", days: 2, deputyRoleId: null, routes: {} }, triageRoleId: "triage", fallbackRoleId: "fallback", roles: [] },
} as unknown as State);
const closed = (who: Actor, type: string, c: ReducedCase, payload: Record<string, unknown> = {}, projects: unknown[] = []) => closedTo(who, { type, target: "c1", payload }, world(c, projects));

const pending = { state: "pending", seatId: "s_quality", since: 1, dueDay: 3, forwardFrom: 2, waitsOn: null, auto: false } as CaseReview;

it("a private idea is not there for a manager, whatever the event, and any other idea is", () => {
  const types = ["case.read", "case.decided", "case.handed", "case.asked", "case.discussion", "case.invited", "case.checkin", "case.override", "case.reviewed", "case.costed", "case.provisional",
    "case.step.added", "case.step.answered", "case.merged", "case.linked", "case.appeal.decided", "case.reopened", "case.commented", "case.followed", "case.revised", "case.answered", "case.withdrawn"];
  for (const type of types) {
    for (const c of [kase(), kase({ review: pending }), kase({ routeId: null })]) {
      expect(closed(manager, type, c), type).toBe(true);
      expect(mayWrite(manager, { type, target: "c1", payload: {} }, world(c), "en"), type).toEqual({ ok: false, error: "No such case." });
    }
    expect(closed(manager, type, kase({}, "everyone")), type).toBe(false);
    expect(closed(manager, type, kase({}, "custom")), type).toBe(false);
    for (const who of ["u_raiser", "u_desk"]) expect(closed(actor(who), type, kase()), `${who} ${type}`).toBe(false);
  }
});

it("raising, projects and ideas are not asked here", () => {
  for (const type of ["case.raised", "project.commented", "idea.asked", "day.advanced"]) expect(closed(manager, type, kase()), type).toBe(false);
});

it("the review seat works on a private raise while its review is pending, and no longer", () => {
  for (const type of ["case.reviewed", "case.asked", "case.merged", "case.linked", "case.handed", "case.override", "case.decided", "case.costed"]) {
    expect(closed(actor("u_quality"), type, kase({ review: pending })), type).toBe(false);
    expect(closed(actor("u_quality"), type, kase({ review: { ...pending, state: "forwarded" } as unknown as CaseReview })), type).toBe(true);
  }
  expect(closed(actor("u_quality"), "case.commented", kase({ review: pending }))).toBe(true);
});

it("the triage and fallback roles move a raise without a route to its desk, and do nothing else to it", () => {
  for (const who of ["u_triage", "u_fallback"]) {
    expect(closed(actor(who), "case.override", kase({ routeId: null }))).toBe(false);
    expect(closed(actor(who), "case.override", kase())).toBe(true);
    expect(closed(actor(who), "case.handed", kase({ routeId: null }))).toBe(true);
  }
});

it("a step's own person answers that step, and only that one", () => {
  const steps = [{ id: "s1", kind: "approval", toUserId: "u_triage", byUserId: "u_desk" }, { id: "s2", kind: "approval", toUserId: "u_fallback", byUserId: "u_desk" }] as unknown as ReducedCase["steps"];
  expect(closed(actor("u_triage"), "case.step.answered", kase({ steps }), { stepId: "s1" })).toBe(false);
  expect(closed(actor("u_triage"), "case.step.answered", kase({ steps }), { stepId: "s2" })).toBe(true);
  expect(closed(actor("u_triage"), "case.step.removed", kase({ steps }), { stepId: "s1" })).toBe(true);
});

it("whoever stopped the project sends its idea back", () => {
  const project = { id: "p1", sources: [], history: [{ type: "project.stopped", actorUserId: "u_triage" }], memberUserIds: [], authorUserIds: [], invites: [], followerUserIds: [], leadUserId: null };
  const c = kase({ status: "decided", decided: { answer: "yes", projectId: "p1" } as unknown as ReducedCase["decided"] });
  expect(closed(actor("u_triage"), "case.reopened", c, { why: "stopped" }, [project])).toBe(false);
  expect(closed(manager, "case.reopened", c, { why: "stopped" }, [project])).toBe(true);
});

it("the server writes a person's event through mayWrite; what still asks mayAppend writes no case event or asks closedTo too", () => {
  const dir = path.join(__dirname, "../../../../src/server");
  const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && /\bmayAppend\(/.test(readFileSync(path.join(dir, f), "utf8")));
  // A card's reply button, the right to write in an idea's folder (opened first), the agent's project events, and a stop, which asks
  // closedTo itself.
  expect(files.sort()).toEqual(["actions/agent.ts", "actions/project-stop.ts", "files/access.ts", "teams/channel.ts"]);
});
