// The answer date of a case: the check-in of a discussion, the deadline fact, the hand-over to the deputy, the seat above,
// and a desk nobody sits at.
import { seatsOfRole } from "@/features/auth/identity";
import { cycleEvents } from "@/features/cases/no";
import type { State } from "@/features/cases/reducer";
import { byClock } from "@/features/clock/actor";
import type { Due, SeatAbove } from "@/features/clock/due";
import { idemKeyOf, targetSeat } from "@/features/due/kinds/shared";
import { cycleKey, hasCycleFact, type ReducedCase } from "./cycle";

/** The seat of the deadline fact for this day, unless the case was already handed over for it in this cycle. */
function handoverSeat(c: ReducedCase, dueDay: number): string | null {
  const history = cycleEvents(c);
  // Only the clock's own events count, so a hand-over a person labelled "deadline" cannot stop the real one.
  if (history.some((e) => e.type === "case.handed" && e.payload.why === "deadline" && byClock(e))) return null;
  const f = history.find((e) => e.type === "clock.due" && e.payload.kind === "deadline" && e.payload.dueDay === dueDay && byClock(e));
  return f?.payload.toRoleHolderId ?? null;
}

const escalationFact = (c: ReducedCase) =>
  cycleEvents(c).find((e) => e.type === "clock.due" && e.payload.kind === "escalation");

/**
 * The second level (company rule escalation_days): a case still open that many working days after its
 * answer date goes to the seat above the desk that owes the answer, once per case. First the fact, which
 * sends the mails, also when nobody is above; a run later the hand-over to the fact's seat.
 */
function escalation(c: ReducedCase, days: number, today: number, above: SeatAbove): Due | null {
  if (days <= 0 || c.dueDay + days >= today) return null;
  // Only this cycle's facts count: a reopened case is escalated again from its new answer date.
  const fact = escalationFact(c);
  if (!fact) {
    const desk = c.route?.ownerRoleId ?? c.assigneeRoleId;
    const to = desk ? above(desk, c.assigneeRoleId ? [c.assigneeRoleId] : []) : null;
    return { kind: "escalation", target: c.id, dueDay: c.dueDay, toRoleHolderId: to, idemKey: cycleKey(`clk:escalate:${c.id}`, c) };
  }
  const to = fact.payload.toRoleHolderId ?? null;
  const handedUp = cycleEvents(c).some((e) => e.type === "case.handed" && e.payload.why === "escalation");
  if (to === null || to === c.assigneeSeatId || handedUp) return null;
  const idemKey = cycleKey(`clk:escalate:${c.id}:handover`, c);
  return { kind: "handover", why: "escalation", target: c.id, dueDay: c.dueDay, toRoleHolderId: to, idemKey };
}

/** The deadline fact is in: the deputy takes the case, or the seat above. Once the second level has started, the deputy no longer does. */
function afterDeadlineFact(state: State, c: ReducedCase, today: number, above: SeatAbove): Due | null {
  const to = state.rules.deadlineHandover && !escalationFact(c) ? handoverSeat(c, c.dueDay) : null;
  if (!to) return escalation(c, state.rules.escalationDays, today, above);
  return { kind: "handover", target: c.id, dueDay: c.dueDay, toRoleHolderId: to, idemKey: cycleKey(`clk:handover:${c.id}`, c) };
}

/** Past its answer date and somebody owes the answer: a case without a route has a deadline like any other once it sits on a desk. */
const isLate = (c: ReducedCase, today: number): boolean =>
  c.open && c.dueDay < today && (c.route !== null || c.assigneeSeatId !== null);

/** A late case: the check-in of a running discussion, else the deadline fact, else what follows it. */
export function answerDues(state: State, c: ReducedCase, today: number, above: SeatAbove): Due[] {
  if (!isLate(c, today)) return [];
  const out: Due[] = [];
  const talk = c.status === "discussion" ? c.discussion : null;
  if (talk && !talk.ready) {
    if (!hasCycleFact(c, "checkin", c.dueDay)) {
      out.push({ kind: "checkin", target: c.id, dueDay: c.dueDay, idemKey: idemKeyOf("checkin", c.id, c.dueDay) });
    }
    // No check-in came escalation_days after its day: the case is handled like a late answer from then on, at exactly that day.
    const { escalationDays } = state.rules;
    if (escalationDays <= 0 || today < c.dueDay + escalationDays) return out;
  }
  if (hasCycleFact(c, "deadline", c.dueDay)) {
    const next = afterDeadlineFact(state, c, today, above);
    return next ? [...out, next] : out;
  }
  const atOwner = c.assigneeRoleId !== null && c.assigneeRoleId === (c.route?.ownerRoleId ?? null);
  const to = targetSeat(state, c.route, atOwner);
  out.push({ kind: "deadline", target: c.id, dueDay: c.dueDay, toRoleHolderId: to, idemKey: idemKeyOf("deadline", c.id, c.dueDay) });
  return out;
}

/**
 * A desk nobody sits at cannot answer: the case goes on at once, to the route's other desk (the deputy's, or back to
 * the owner's) when someone sits there, else to the seat above. Once per seat.
 */
export function vacantDeskDue(state: State, c: ReducedCase, above: SeatAbove): Due | null {
  if ((c.status !== "open" && c.status !== "discussion") || c.assigneeSeatId === null || c.assigneeRoleId === null) return null;
  if (seatsOfRole(state.seats, c.assigneeRoleId).some((s) => s.userId !== null)) return null;
  const atOwner = c.assigneeRoleId === (c.route?.ownerRoleId ?? null);
  const to = (c.route ? targetSeat(state, c.route, atOwner) : null) ?? above(c.assigneeRoleId, []);
  if (to === null || to === c.assigneeSeatId) return null;
  const idemKey = `clk:vacant:${c.id}:${c.assigneeSeatId}`;
  return { kind: "handover", why: "vacant", target: c.id, dueDay: c.dueDay, toRoleHolderId: to, idemKey };
}
