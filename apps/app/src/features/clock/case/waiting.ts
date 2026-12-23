// A case that waits for somebody: the desk that has to pass it on, the raiser who was asked, the people invited to discuss it.
import type { Due } from "../due";
import { idemKeyOf } from "../kinds/shared";
import { hasCycleFact, type ReducedCase } from "./cycle";

/** A raise no route owns sits on the fallback desk (features/cases/stamp.ts): after this many working days it is reminded to pass it on. */
export const TRIAGE_REMIND_DAYS = 1;

/** A question the raiser has not answered: a reminder after this many working days ... */
export const QUESTION_REMIND_DAYS = 3;
/** ... and after this many the case is open on the desk again, without an answer. */
export const QUESTION_RETURN_DAYS = 5;

/**
 * A raise without a route waits on the fallback desk to be passed on: one reminder to that desk, while it
 * has neither a route (a manager's case.override gives it one) nor a hand-over.
 */
export function triageDue(c: ReducedCase, today: number): Due | null {
  if (c.status !== "open" || c.route !== null || c.assigneeSeatId === null || c.handed.length > 0) return null;
  const due = c.raisedDay + TRIAGE_REMIND_DAYS;
  if (today < due || hasCycleFact(c, "triage", due)) return null;
  return { kind: "triage", target: c.id, dueDay: due, idemKey: idemKeyOf("triage", c.id, due) };
}

/**
 * A question nobody answers must not pause a case for ever: one reminder to the raiser, then the case goes back to the
 * desk as open (the scheduler writes case.unanswered) and its answer date runs again. The days are the company's
 * question_days; the reminder stays at 3 working days, or one day before the return when that is earlier.
 */
export function questionDue(c: ReducedCase, today: number, questionDays: number): Due | null {
  const q = c.status === "asked" ? c.question : null;
  if (!q || q.answer) return null;
  const waited = today - q.day;
  if (waited >= questionDays) {
    return { kind: "unanswered", target: c.id, dueDay: q.day + questionDays, idemKey: idemKeyOf("unanswered", c.id, q.day) };
  }
  const remindDays = Math.min(QUESTION_REMIND_DAYS, questionDays - 1);
  if (waited < remindDays || hasCycleFact(c, "question", q.day + remindDays)) return null;
  return { kind: "question", target: c.id, dueDay: q.day + remindDays, idemKey: idemKeyOf("question", c.id, q.day) };
}

/** Invitees (user ids) with no view in the round that is under way: neither a comment since it began nor a decline since they were last asked. */
function outstandingViews(c: ReducedCase, invitedUserIds: readonly string[]): string[] {
  const h = c.history;
  // The round began at the latest check-in, else with the discussion itself.
  const roundStart = h.findLastIndex((e) => e.type === "case.checkin" || e.type === "case.discussion");
  return invitedUserIds.filter((u) => {
    const asked = h.findLastIndex((e) =>
      (e.type === "case.discussion" || e.type === "case.invited") && (e.payload.invitedUserIds ?? []).includes(u));
    const declined = h.findLastIndex((e) => e.type === "case.invite.declined" && e.actorUserId === u) > asked;
    const commented = h.some((e, i) => i > roundStart && e.type === "case.commented" && e.actorUserId === u);
    return !declined && !commented;
  });
}

/**
 * An invitee's view is due by the next check-in: one fact on the working day before it, once per check-in day, while
 * someone has neither commented in the round nor declined.
 */
export function viewDue(c: ReducedCase, today: number): Due | null {
  const talk = c.status === "discussion" ? c.discussion : null;
  if (!c.open || !talk || talk.ready || today < c.dueDay - 1 || today > c.dueDay) return null;
  if (hasCycleFact(c, "view", c.dueDay) || outstandingViews(c, talk.invitedUserIds).length === 0) return null;
  return { kind: "view", target: c.id, dueDay: c.dueDay, idemKey: idemKeyOf("view", c.id, c.dueDay) };
}
