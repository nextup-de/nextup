// Who a late project is escalated to. With a company calendar (workdays) only a clock.due fact in the log escalates: one kind
// for a draft, one for a running project that stalled, one for a late start or a late measure. Without one the due day alone does.
import type { SeatRow } from "@/features/auth/identity";
import type { CaseEvent } from "@/features/cases/events";
import type { Route } from "@/features/company/types";
import { STALLED_ENDERS } from "./activity";
import type { DraftFacts } from "./handlers/shared";
import type { ProjectEscalation, ReducedProject } from "./types";

/** The desk above the lead on the route; every field is null for a project without a route. */
export type DeskAbove = { to: string | null; toSeatId: string | null; toRoleId: string | null };

type Seats = readonly SeatRow[];
export type EscalationContext = {
  seats: Seats;
  workdays: boolean;
  desk: DeskAbove;
  /** The facts of a draft that is still in planning; null for every other project. */
  draft: DraftFacts | null;
};

/** The route's owner desk, or the deputy's when the lead sits on the owner seat (by user id, never by name). */
export function deskAbove(p: ReducedProject, route: Route | null, seats: Seats): DeskAbove {
  if (!route) return { to: null, toSeatId: null, toRoleId: null };
  const ownerUserId = route.ownerSeatId ? seats.find((s) => s.id === route.ownerSeatId)?.userId ?? null : null;
  const leadIsOwner = p.leadUserId !== null && ownerUserId === p.leadUserId;
  return leadIsOwner
    ? { to: route.deputy, toSeatId: route.deputySeatId ?? null, toRoleId: route.deputyRoleId ?? null }
    : { to: route.owner.name, toSeatId: route.ownerSeatId ?? null, toRoleId: route.ownerRoleId ?? null };
}

const seatOfFact = (fact: CaseEvent | undefined, seats: Seats): SeatRow | undefined =>
  fact && seats.find((s) => s.id === fact.payload.toRoleHolderId);

/** The working day after the one the fact is about. */
const dayAfterDue = (p: ReducedProject, fact: CaseEvent): number => (fact.payload.dueDay ?? p.dueDay ?? 0) + 1;

/** No company calendar: the desk above has it from the day after the due day. */
function byDueDay(p: ReducedProject, { to, toSeatId, toRoleId }: DeskAbove, isDraft: boolean): ProjectEscalation | null {
  if (!p.overdue || !to || p.dueDay === null) return null;
  const what = isDraft ? "draft" : p.status === "planning" ? "start" : "measure";
  return { to, toSeatId, toRoleId, from: p.lead, day: p.dueDay + 1, live: p.dueDay + 1 >= 0, what };
}

/** A draft: the latest draft fact since the lead last changed, for the lead now; it ends when the start day is moved. */
function ofDraft(p: ReducedProject, draft: DraftFacts, seats: Seats): ProjectEscalation | null {
  if (p.leadState !== "taken" || p.waitsForApproval) return null;
  const forLeadNow = (e: CaseEvent) => (e.payload.userId ?? null) === null || e.payload.userId === p.leadUserId;
  const at = p.history.findLastIndex((e, i) =>
    i > draft.reassignedAt && e.type === "clock.due" && e.payload.kind === "draft" && forLeadNow(e));
  const fact = p.history[at];
  const seat = seatOfFact(fact, seats);
  if (!seat) return null;
  return { to: seat.label, toSeatId: seat.id, toRoleId: seat.roleId, from: p.lead, day: dayAfterDue(p, fact), live: draft.movedAt < at, what: "draft" };
}

/**
 * A stalled fact stands until something after it, in the order of the log (not by day alone), moved the project:
 * activity, a new done-by date, a pause or a new lead. Done and stop leave the running status.
 */
function ofStalled(p: ReducedProject, seats: Seats): ProjectEscalation | null {
  const at = p.history.findLastIndex((e) => e.type === "clock.due" && e.payload.kind === "stalled");
  if (at < 0 || p.history.some((e, i) => i > at && STALLED_ENDERS.has(e.type))) return null;
  const fact = p.history[at];
  const day = fact.payload.dueDay ?? 0;
  const toUserId = fact.payload.userId ?? null;
  const seat = seatOfFact(fact, seats);
  if (seat) return { to: seat.label, toSeatId: seat.id, toRoleId: seat.roleId, toUserId, from: p.lead, day, live: true, what: "stalled" };
  if (toUserId === null) return null;
  return { to: "", toSeatId: null, toRoleId: null, toUserId, from: p.lead, day, live: true, what: "stalled" };
}

/** A start fact while planning, a measure fact for a check still owed; nothing else escalates. */
function ofStartOrMeasure(p: ReducedProject, seats: Seats): ProjectEscalation | null {
  const what = p.status === "planning" ? "start" : p.status === "measuring" ? "measure" : null;
  if (what === null) return null;
  const stillOwed = (e: CaseEvent) => p.checks.some((c) => c.check === e.payload.check && !c.measured);
  const fact = p.history.findLast((e) =>
    e.type === "clock.due" && e.payload.kind === what && (what === "start" || stillOwed(e)));
  const seat = seatOfFact(fact, seats);
  if (!fact || !seat) return null;
  return { to: seat.label, toSeatId: seat.id, toRoleId: seat.roleId, from: p.lead, day: dayAfterDue(p, fact), live: true, what };
}

/** Where the project is escalated to now, or null. Reads its status, checks and due day, so those are derived first. */
export function escalationOf(p: ReducedProject, { seats, workdays, desk, draft }: EscalationContext): ProjectEscalation | null {
  if (!workdays) return byDueDay(p, desk, draft !== null);
  if (draft) return ofDraft(p, draft, seats);
  if (p.status === "running") return ofStalled(p, seats);
  return ofStartOrMeasure(p, seats);
}
