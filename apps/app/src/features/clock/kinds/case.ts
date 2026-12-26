// The case area of the clock: its kinds and the working days they wait. New case kinds go here, never in ../due.ts;
// what falls due is worked out in features/due/kinds/case.ts.

/**
 * revisit: a no comes back on its day; appeal: the second look is due (check 2: the seat above is brought in);
 * view: an invitee's view is due by the next check-in.
 */
export const CASE_DUE_KINDS = [
  "deadline", "checkin", "handover", "escalation", "question", "unanswered", "triage", "revisit", "appeal", "view",
] as const;
export type CaseDueKind = (typeof CASE_DUE_KINDS)[number];

/** A raise no route owns sits on the fallback desk (features/cases/stamp.ts): after this many working days it is reminded to pass it on. */
export const TRIAGE_REMIND_DAYS = 1;

/** A question the raiser has not answered: a reminder after this many working days ... */
export const QUESTION_REMIND_DAYS = 3;
/** ... and after this many the case is open on the desk again, without an answer. */
export const QUESTION_RETURN_DAYS = 5;
