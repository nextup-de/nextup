// What every case handler reads and writes while reduce() replays a log: the seed's lookups and the cases, ideas, problems and
// project book being built. One context per reduce() call; the handlers in this folder change it in place, in log order.
import { DEMO_CLOCK, type ClockSpec } from "@/features/clock";
import type { SeatRow } from "@/features/auth/identity";
import { emptyOverload } from "@/features/overload/reduce";
import type { OverloadState } from "@/features/overload/types";
import type { Route } from "@/features/company/types";
import { loopRules, type LoopRules } from "@/features/loop/rules";
import { newBook } from "@/features/projects/reduce";
import type { CaseEvent, CaseKind, EventLog, EventPayload } from "../events";
import { fallbackSeat } from "@/features/company/fallback-seat";
import type { ReduceSeed, ReducedCase, ReducedIdea, ReducedProblem } from "../reducer";

type Reopen = ReducedCase["reopens"][number];

export type ReduceCtx = {
  seed: ReduceSeed; overload: OverloadState; day: number; routes: Route[]; seats: SeatRow[]; clock: ClockSpec; workdays: boolean;
  cases: Record<string, ReducedCase>; order: string[]; ideas: Record<string, ReducedIdea>; problems: Record<string, ReducedProblem>;
  rules: LoopRules; book: ReturnType<typeof newBook>;
  // The answer date a reopen carried (case.reopened dueDay): the new cycle's own, when the clock gave one.
  cycleDue: Map<string, number>;
};

/** One event as a handler gets it: the payload (never missing), the whole day, the target id ("" for none) and the actor's user id. */
export type Ev = { ev: CaseEvent; pl: EventPayload; d: number; target: string; uid: string | null };
export type Handler = (ctx: ReduceCtx, x: Ev) => void;

export function newContext(seed: ReduceSeed, log: EventLog): ReduceCtx {
  const overload = emptyOverload();
  const day = log.day | 0;
  const seats = seed.seats ?? [];
  const clock = seed.clock ?? DEMO_CLOCK;
  return {
    seed, overload, day, routes: seed.routes, seats, clock, workdays: clock.mode === "workdays",
    cases: {}, order: [], ideas: {}, problems: {}, rules: loopRules(seed.loop), book: newBook(), cycleDue: new Map<string, number>(),
  };
}

export const routeOf = (ctx: ReduceCtx, id: string | null) => ctx.routes.find((r) => r.id === id) ?? null;
export const roleOfSeat = (ctx: ReduceCtx, seatId: string | null) => (seatId === null ? null : ctx.seats.find((s) => s.id === seatId)?.roleId ?? null);
const occupiedSeat = (ctx: ReduceCtx, seatId: string | null | undefined) =>
  (seatId ? ctx.seats.find((x) => x.id === seatId && x.userId !== null) ?? null : null);

export type CaseRow = {
  kind?: CaseKind; title: string; body?: string; from: string; fromDept?: string; routeId?: string | null; assignee: string; raisedDay?: number;
  reason?: string; upside?: string; linkedIdea?: string; fromUserId?: string | null; seatId?: string | null;
};

export const freshCase = (ctx: ReduceCtx, id: string, row: CaseRow, isSeed: boolean): ReducedCase => {
  const c: ReducedCase = {
    id, seed: isSeed, kind: row.kind ?? "problem", title: row.title, body: row.body ?? "", from: row.from, fromDept: row.fromDept ?? "",
    fromUserId: row.fromUserId ?? null, assigneeSeatId: row.seatId ?? null, assigneeRoleId: roleOfSeat(ctx, row.seatId ?? null),
    routeId: row.routeId ?? null, assignee: row.assignee, raisedDay: row.raisedDay ?? 0,
    reason: row.reason ?? "", upside: row.upside ?? "", linkedIdea: row.linkedIdea ?? null,
    status: "open", read: null, decided: null, withdrawn: null, question: null, handed: [], building: null, shipped: null,
    override: null, discussion: null, versions: [],
    decisions: [], passes: 0, notNowInRow: 0, appeal: null, reopens: [], cycleStartDay: row.raisedDay ?? 0, dueFloor: null, reopenSeq: null, decidedSeq: null,
    follows: null, followedBy: [], sameAs: null, related: [], merged: null, mergedIn: [], links: [], folder: null,
    review: null, cost: null, approvals: null, approvalRuns: [], openingRunId: null, steps: [],
    pausedDays: 0, pausedSince: null, history: [],
    route: null, age: 0, clock: 0, open: true, archived: false, overdue: false, dueDay: 0, escalated: null,
  };
  c.versions.push({ version: 1, day: c.raisedDay, by: c.from, byUserId: c.fromUserId, title: c.title, body: c.body, overall: null });
  ctx.cases[id] = c;
  ctx.order.push(id);
  return c;
};

/**
 * The case is open on a desk again, in a new cycle from today. The event is already in the history: its place is the
 * boundary every later reader uses, so two events of one day stay in order. The seat: the one the event named when it is
 * occupied, else the route owner's, else the fallback desk (features/cases/stamp.ts) - never an empty seat.
 */
export const reopen = (
  ctx: ReduceCtx, c: ReducedCase, ev: CaseEvent, why: Reopen["why"], seatHint: string | null, dueDay: number | null | undefined,
) => {
  const d = ev.day | 0;
  c.reopens.push({ why, day: d, by: ev.actor });
  c.reopenSeq = c.history.length - 1;
  c.decided = null;
  c.status = "open";
  c.question = null;
  c.discussion = null;
  c.cycleStartDay = d;
  c.pausedDays = 0;
  c.pausedSince = null;
  c.dueFloor = null;
  if (Number.isInteger(dueDay) && (dueDay as number) >= d) ctx.cycleDue.set(c.id, dueDay as number);
  else ctx.cycleDue.delete(c.id);
  const seat = occupiedSeat(ctx, seatHint)
    ?? occupiedSeat(ctx, routeOf(ctx, c.routeId)?.ownerSeatId)
    ?? fallbackSeat({ seats: ctx.seats, roles: ctx.seed.roles });
  if (seat) {
    c.assignee = seat.label;
    c.assigneeSeatId = seat.id;
    c.assigneeRoleId = seat.roleId;
  }
};

// The review of a raise ends when the case leaves the review seat's hands for another reason than the forward.
export const endReview = (c: ReducedCase) => {
  if (c.review !== null && c.review.state === "pending") c.review = { ...c.review, state: "ended" };
};

/** A paused clock runs again: the days it stood still so far are added to the paused days. */
export const unpause = (c: ReducedCase, d: number) => { if (c.pausedSince !== null) { c.pausedDays += d - c.pausedSince; c.pausedSince = null; } };
