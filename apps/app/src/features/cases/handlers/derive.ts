// What reduce() derives per case once every event is applied: age, clock, overdue, escalation.
import { cycleEvents } from "../no";
import type { ReducedCase } from "../reducer";
import { routeOf, type ReduceCtx } from "./context";

export function deriveCase(ctx: ReduceCtx, c: ReducedCase, promise: number): void {
  const { day, rules, seats, cycleDue } = ctx;
  const route = routeOf(ctx, c.routeId);
  c.route = route;
  c.age = day - c.raisedDay;
  const stopDay = c.decided ? c.decided.day : c.withdrawn ? c.withdrawn.day : c.merged ? c.merged.day : c.building ? c.building.day : c.shipped ? c.shipped.day : null;
  const paused = c.pausedDays + (c.pausedSince !== null ? day - c.pausedSince : 0);
  // The answer date and the clock count from the cycle's start: the raise day, until the case is reopened (D12).
  c.clock = Math.max(0, (stopDay !== null ? stopDay : day) - c.cycleStartDay - paused);
  c.open = c.status === "open" || c.status === "discussion";
  c.archived = c.status === "decided" || c.status === "withdrawn" || c.status === "merged";
  const talk = c.status === "discussion" ? c.discussion : null;
  if (talk) {
    // In a discussion the next check-in is what is due - or, once it said "decide", the decision.
    const last = talk.rounds[talk.rounds.length - 1];
    talk.round = talk.rounds.length + (talk.ready ? 0 : 1);
    talk.lastDay = talk.startedDay + rules.discussEveryDays * rules.discussMaxRounds;
    c.dueDay = (last ? last.day : talk.startedDay) + rules.discussEveryDays;
    c.overdue = day > c.dueDay;
  } else {
    c.dueDay = Math.max((cycleDue.get(c.id) ?? c.cycleStartDay + promise) + paused, c.dueFloor ?? -Infinity);
    // A pass that gave the new desk more time moves the date it is late on.
    c.overdue = c.open && (c.dueFloor === null && !cycleDue.has(c.id) ? c.clock > promise : day > c.dueDay);
  }
  // The route's owner takes it if the case sat with someone else, otherwise the owner's deputy.
  // The original owner keeps it too - both can act.
  // By role (D8): a case on the owner's role goes to the deputy, anything else to the owner.
  const atOwner = route !== null && c.assigneeRoleId !== null && c.assigneeRoleId === (route.ownerRoleId ?? null);
  const to = route ? (atOwner ? route.deputy : route.owner.name) : null;
  const toSeatId = route ? (atOwner ? route.deputySeatId ?? null : route.ownerSeatId ?? null) : null;
  const toRoleId = route ? (atOwner ? route.deputyRoleId ?? null : route.ownerRoleId ?? null) : null;
  if (!ctx.workdays) {
    c.escalated = c.overdue && to ? { to, from: c.assignee, day: c.dueDay + 1, live: c.dueDay + 1 >= 0, toSeatId, toRoleId } : null;
  } else {
    // Workdays (D11): only the latest stored deadline fact escalates, and only while the case is open.
    // Per cycle (D24): only the facts after the case's last reopen count.
    const cycle = cycleEvents(c);
    const fact = c.open ? [...cycle].reverse().find((e) => e.type === "clock.due" && e.payload.kind === "deadline") : undefined;
    const seat = fact ? seats.find((s) => s.id === fact.payload.toRoleHolderId) : undefined;
    // LOOP-R1 (D17): a deadline hand-over after the latest fact ends the escalation; the seat now holds the case.
    const handedAfter = fact !== undefined && cycle.indexOf(fact) < cycle.findLastIndex((e) => e.type === "case.handed" && e.payload.why === "deadline");
    c.escalated = fact && seat && !handedAfter
      ? { to: seat.label, from: c.assignee, day: (fact.payload.dueDay ?? c.dueDay) + 1, live: true, toSeatId: seat.id, toRoleId: seat.roleId }
      : null;
  }
}
