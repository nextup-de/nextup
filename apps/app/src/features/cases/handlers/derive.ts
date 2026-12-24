// What reduce() derives per case once every event is applied: age, clock, overdue, escalation.
import type { Route } from "@/features/company/types";
import { cycleEvents } from "../no";
import type { ReducedCase } from "../reducer";
import { routeOf, type ReduceCtx } from "./context";

type Escalation = NonNullable<ReducedCase["escalated"]>;

export function deriveCase(ctx: ReduceCtx, c: ReducedCase, promise: number): void {
  const { day } = ctx;
  c.route = routeOf(ctx, c.routeId);
  c.age = day - c.raisedDay;
  const stopped = c.decided ?? c.withdrawn ?? c.merged ?? c.building ?? c.shipped;
  const paused = c.pausedDays + (c.pausedSince !== null ? day - c.pausedSince : 0);
  // The answer date and the clock count from the cycle's start: the raise day, until the case is reopened.
  c.clock = Math.max(0, (stopped ? stopped.day : day) - c.cycleStartDay - paused);
  c.open = c.status === "open" || c.status === "discussion";
  c.archived = c.status === "decided" || c.status === "withdrawn" || c.status === "merged";
  if (c.status === "discussion" && c.discussion) dueInTalk(ctx, c, c.discussion);
  else dueByPromise(ctx, c, promise, paused);
  c.escalated = ctx.workdays ? escalatedByFact(ctx, c) : escalatedByCount(c);
}

/** In a discussion the next check-in is what is due - or, once it said "decide", the decision. */
function dueInTalk({ day, rules }: ReduceCtx, c: ReducedCase, talk: NonNullable<ReducedCase["discussion"]>): void {
  const last = talk.rounds[talk.rounds.length - 1];
  talk.round = talk.rounds.length + (talk.ready ? 0 : 1);
  talk.lastDay = talk.startedDay + rules.discussEveryDays * rules.discussMaxRounds;
  c.dueDay = (last ? last.day : talk.startedDay) + rules.discussEveryDays;
  c.overdue = day > c.dueDay;
}

/** The day the answer was promised for, moved by the days the case waited on its raiser. */
function dueByPromise({ day, cycleDue }: ReduceCtx, c: ReducedCase, promise: number, paused: number): void {
  const ownDue = cycleDue.get(c.id);
  c.dueDay = Math.max((ownDue ?? c.cycleStartDay + promise) + paused, c.dueFloor ?? -Infinity);
  // A pass that gave the new desk more time moves the date it is late on.
  const plainPromise = c.dueFloor === null && ownDue === undefined;
  c.overdue = c.open && (plainPromise ? c.clock > promise : day > c.dueDay);
}

/**
 * Who a late case goes to: the route's owner if the case sat with someone else, otherwise the owner's deputy.
 * The original owner keeps it too - both can act.
 * By role: a case on the owner's role goes to the deputy, anything else to the owner.
 */
function nextDesk(route: Route, assigneeRoleId: string | null) {
  const atOwner = assigneeRoleId !== null && assigneeRoleId === (route.ownerRoleId ?? null);
  return atOwner
    ? { to: route.deputy, toSeatId: route.deputySeatId ?? null, toRoleId: route.deputyRoleId ?? null }
    : { to: route.owner.name, toSeatId: route.ownerSeatId ?? null, toRoleId: route.ownerRoleId ?? null };
}

/** Plain days: a late case escalates by itself the day after it was due. */
function escalatedByCount(c: ReducedCase): Escalation | null {
  if (!c.overdue || !c.route) return null;
  const { to, toSeatId, toRoleId } = nextDesk(c.route, c.assigneeRoleId);
  return to ? { to, from: c.assignee, day: c.dueDay + 1, live: c.dueDay + 1 >= 0, toSeatId, toRoleId } : null;
}

/**
 * Workdays: only the latest stored deadline fact escalates, and only while the case is open.
 * Per cycle: only the facts after the case's last reopen count.
 */
function escalatedByFact({ seats }: ReduceCtx, c: ReducedCase): Escalation | null {
  if (!c.open) return null;
  const cycle = cycleEvents(c);
  const at = cycle.findLastIndex((e) => e.type === "clock.due" && e.payload.kind === "deadline");
  if (at < 0) return null;
  // A deadline hand-over after the latest fact ends the escalation; the seat now holds the case.
  if (cycle.findLastIndex((e) => e.type === "case.handed" && e.payload.why === "deadline") > at) return null;
  const { toRoleHolderId, dueDay } = cycle[at].payload;
  const seat = seats.find((s) => s.id === toRoleHolderId);
  if (!seat) return null;
  return { to: seat.label, from: c.assignee, day: (dueDay ?? c.dueDay) + 1, live: true, toSeatId: seat.id, toRoleId: seat.roleId };
}
