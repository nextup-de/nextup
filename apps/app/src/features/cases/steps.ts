// The steps before the desk's yes (Kevin, 30 Nov 2026, nextup#1046; nextup-context decisions/2026-11-30_schritte-vor-dem-ja.md).
// The desk opens an idea and adds what it needs before it decides: an approval (yes or no, with an amount for funding), a check
// with someone, a question to the raiser, a simple trial, or its own step. Its yes comes last, once every step of the current
// round is done or removed and no approval says no. A no to the idea (Reject) is not final: the raiser may change it and send it
// again, and the steps of the earlier round stay as history but no longer count. Pure: the reducer writes CaseStep, pages read it.

/** What a step asks for. Only approvals count to APPROVAL_STEPS_MAX. */
export const STEP_KINDS = ["approval", "check", "ask", "trial", "own"] as const;
export type StepKind = (typeof STEP_KINDS)[number];

/** At most this many approvals per idea and round, those company rules add included. */
export const APPROVAL_STEPS_MAX = 3;
/** The length of a step's name (an own step, a trial, what to check) and of an answer. A trial's result is one line. */
export const STEP_TITLE_MAX = 200;
export const STEP_TEXT_MAX = 1000;
export const TRIAL_RESULT_MAX = 200;
/** Working days without an answer before the step is reminded by itself (no escalation, as on 16 Nov). */
export const STEP_REMIND_DAYS = 3;
/** A trial ends at most this many days ahead. */
export const TRIAL_MAX_DAYS = 365;

/** An approval says yes or no and may change its mind until the idea is decided; every other kind is done once. */
export type StepAnswer = "yes" | "no" | "done";

export type CaseStepAnswer = { answer: StepAnswer; text: string; day: number; by: string; byUserId: string | null };

export type CaseStep = {
  /** The case.step.added event's id. */
  id: string;
  kind: StepKind;
  /** What the step is about, in the adder's words; an approval may leave it empty ("Approval"). */
  title: string;
  /** The person asked: the approver, the person to check with, the raiser, the trial's person; an own step is the adder's. */
  to: string;
  toUserId: string | null;
  /** An approval's amount in whole euros (funding); null when none. */
  amountEur: number | null;
  /** A trial's end day; null for every other kind. */
  endDay: number | null;
  /** The round of judgement the step belongs to: the case's reopen count when it was added. */
  round: number;
  day: number; by: string; byUserId: string | null;
  /** Added by a company rule, not by a person. */
  byRule: boolean;
  /** The latest answer; an approval keeps its earlier ones in `answers`. */
  answer: CaseStepAnswer | null;
  answers: CaseStepAnswer[];
  /** The days someone reminded the person, by hand or by the clock. */
  reminded: number[];
  removed: { day: number; by: string; byUserId: string | null } | null;
};

type StepsOf = { steps: readonly CaseStep[]; reopens: readonly unknown[] };

/** The round a new step joins, and the one whose steps count: every reopen (a resend after a no, a revisit, a second look) starts a new one. */
export const stepRound = (c: Pick<StepsOf, "reopens">): number => c.reopens.length;

/** The steps of the current round that were not removed, in the order they were added. */
export const currentSteps = (c: StepsOf): CaseStep[] => c.steps.filter((s) => s.round === stepRound(c) && s.removed === null);

/** A step still waiting for its person: no answer yet. */
export const stepOpen = (s: CaseStep): boolean => s.answer === null;

/** The approvals the current round holds, against APPROVAL_STEPS_MAX. */
export const approvalCount = (c: StepsOf): number => currentSteps(c).filter((s) => s.kind === "approval").length;

/**
 * Why the desk's yes is not possible yet: a step is still open, or an approval said no (nobody overrules it; the desk sends back or
 * rejects, or the approver changes their answer). null when the yes may come, also with no steps at all.
 */
export function yesBlockedBy(c: StepsOf): "open" | "no" | null {
  const steps = currentSteps(c);
  if (steps.some((s) => s.kind === "approval" && s.answer?.answer === "no")) return "no";
  return steps.some(stepOpen) ? "open" : null;
}

/** Who answers a step: its person. An own step without a person is answered by whoever added it. */
export const stepAnswerer = (s: CaseStep): string | null => s.toUserId ?? s.byUserId;
