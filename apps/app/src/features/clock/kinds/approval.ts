// The approval area of the clock: what falls due on a review and on an approval step. The kinds:
//   review    check 1: the review seat is reminded one working day after the raise; check 2: the raise is forwarded to its desk (a case.reviewed,
//             written by the scheduler, never a fact) on the first day the clock may forward it, never while the raiser is asked.
//   approval  check 1: the step's holders are reminded on its due day; check 2: escalation_days later the step is handed to the seat above.
//   council   a council step nobody answered on its meeting day moves to the next meeting, the working day after.
//   A parallel run (decision C, 16 Nov 2026): each pending approver gets one reminder on their step's due day, APPROVER_REMIND_DAYS working days after
//   they were asked (check 1), and nothing else: no hand-over, no escalation to their manager, no council move.
//   The steps before the desk's yes (Kevin, 30 Nov 2026, nextup#1046):
//   rule      an approval the company's rules ask for and that is not a step of the round yet: the scheduler adds it as case.step.added (as
//             system:clock), as many as fit under APPROVAL_STEPS_MAX; one per person and round (stepId `rule:<round>:<user id>`).
//   step      a step nobody answered STEP_REMIND_DAYS working days after it was added: one reminder to its person (check 1), no escalation.
// Every Due carries originEventId (the approval run's id, `review:<case id>` for a review) and stepId (`<step id>@<due revision>`, or the review's
// identity), and is checked with hasFact(history, kind, dueDay, check, stepId), so each is written once per step revision: two steps due on one day,
// a send-back and its re-answer, and a second run keep their own Dues. Nothing is due in demo mode (dueNow) or for a finished review or run.
import { seatsOfRole } from "@/features/auth/identity";
import { currentStep, dueStepId, lateSeat, nextMeetingDay, openSteps } from "@/features/approvals/steps";
import type { ApprovalStep, CaseApprovals, Council } from "@/features/approvals/types";
import type { ReducedCase, State } from "@/features/cases/reducer";
import { missingRuleApprovals } from "@/features/cases/rule-steps";
import { APPROVAL_STEPS_MAX, currentSteps, STEP_REMIND_DAYS, stepRound } from "@/features/cases/steps";
import type { Due, SeatAbove } from "../due";
import { hasFact, idemKeyOf, targetSeat } from "./shared";

export const APPROVAL_DUE_KINDS = ["review", "approval", "council", "rule", "step"] as const;
export type ApprovalDueKind = (typeof APPROVAL_DUE_KINDS)[number];

/** Working days after the raise the review seat is reminded. */
export const REVIEW_REMIND_DAYS = 1;

export const approvalAfterFacts: (d: Due) => boolean = () => false;

/** The identity of a review's reminder (one per review) and of its forward (one per `forwardFrom`, so an answer that moves the day starts a new key). */
const reviewRemindId = (since: number): string => `review:${since}`;
const reviewForwardId = (since: number, forwardFrom: number): string => `review:${since}@${forwardFrom}`;

type DatedStep = ApprovalStep & { dueDay: number };
type Fact = Omit<Due, "target" | "idemKey"> & { kind: ApprovalDueKind; stepId: string };

/** The Due of one fact about a case, with its key. */
const dueOf = (c: ReducedCase, fact: Fact): Due => ({ ...fact, target: c.id, idemKey: idemKeyOf(fact.kind, c.id, fact.dueDay, fact.check, fact.stepId) });

const stored = (c: ReducedCase, { kind, dueDay, check, stepId }: Fact): boolean => hasFact(c.history, kind, dueDay, check, stepId);

/** The first seat of a role with someone on it. */
const heldSeat = (state: State, roleId: string | undefined): string | null =>
  (roleId === undefined ? null : seatsOfRole(state.seats, roleId).find((s) => s.userId !== null)?.id ?? null);

/** A pending review: its seat's reminder and the forward to the desk. */
function reviewDues(c: ReducedCase, state: State, today: number): Due[] {
  const r = c.review;
  if (!r || r.state !== "pending" || c.archived) return [];
  const out: Due[] = [];
  const originEventId = `review:${c.id}`;
  const remind: Fact = {
    kind: "review", dueDay: r.since + REVIEW_REMIND_DAYS, check: 1, toRoleHolderId: r.seatId, originEventId, stepId: reviewRemindId(r.since),
  };
  if (today >= remind.dueDay && !stored(c, remind)) out.push(dueOf(c, remind));
  // The forward: an open question to the raiser waits, and a raise without a route or whose route has no owner seat is not forwarded.
  if (r.waitsOn === null && today >= r.forwardFrom && c.route !== null) {
    const to = targetSeat(state, c.route, false) ?? c.route.ownerSeatId ?? null;
    const stepId = reviewForwardId(r.since, r.forwardFrom);
    if (to !== null) out.push(dueOf(c, { kind: "review", dueDay: r.forwardFrom, check: 2, toRoleHolderId: to, originEventId, stepId }));
  }
  return out;
}

/** An idea that waits for its judgement, outside a review: only then do the steps before the desk's yes fall due. */
const waitsForJudgement = (c: ReducedCase): boolean =>
  c.decided === null && c.withdrawn === null && (c.status === "open" || c.status === "discussion" || c.status === "asked")
  && c.review?.state !== "pending";

/** The steps before the desk's yes: the approvals the rules ask for and nobody added, and a reminder for each step nobody answered. */
function stepDues(c: ReducedCase, state: State, today: number): Due[] {
  if (!waitsForJudgement(c)) return [];
  const steps = currentSteps(c);
  const round = stepRound(c);
  const room = APPROVAL_STEPS_MAX - steps.filter((s) => s.kind === "approval").length;
  const missing = missingRuleApprovals(c, state).slice(0, Math.max(0, room))
    .map((a) => dueOf(c, { kind: "rule", dueDay: c.cycleStartDay, userId: a.userId, stepId: `rule:${round}:${a.userId}` }));
  const reminders = steps.flatMap((st) => {
    if (st.answer !== null || st.toUserId === null) return [];
    const fact: Fact = { kind: "step", dueDay: st.day + STEP_REMIND_DAYS, check: 1, userId: st.toUserId, stepId: st.id };
    return today < fact.dueDay || stored(c, fact) ? [] : [dueOf(c, fact)];
  });
  return [...missing, ...reminders];
}

/** A parallel run: one reminder for each approver still waiting. */
function parallelDues(c: ReducedCase, run: CaseApprovals, state: State, today: number): Due[] {
  const seatOf = (userId: string) => [...state.seats].sort((a, b) => a.sort - b.sort).find((s) => s.userId === userId)?.id ?? null;
  return openSteps(run).flatMap((step) => {
    if (step.dueDay === null || today < step.dueDay) return [];
    const toRoleHolderId = step.userId !== undefined ? seatOf(step.userId) : heldSeat(state, step.roleId);
    const fact: Fact = { kind: "approval", dueDay: step.dueDay, check: 1, toRoleHolderId, originEventId: run.runId, stepId: dueStepId(step) };
    return stored(c, fact) ? [] : [dueOf(c, fact)];
  });
}

/** A meeting that passed without an answer: the council's step moves to the next one the working day after. */
function meetingDues(c: ReducedCase, run: CaseApprovals, council: Council, step: DatedStep, today: number): Due[] {
  const after = step.dueDay + 1;
  if (today < after) return [];
  const fact: Fact = { kind: "council", dueDay: nextMeetingDay(council, after), originEventId: run.runId, stepId: dueStepId(step) };
  return stored(c, fact) ? [] : [dueOf(c, fact)];
}

/** A budget or role step: its holders are reminded on its due day, the seat above gets it escalation_days later; nothing after that. */
function holderDues(c: ReducedCase, run: CaseApprovals, step: DatedStep, state: State, today: number): Due[] {
  const out: Due[] = [];
  const own = { kind: "approval", originEventId: run.runId, stepId: dueStepId(step) } as const;
  const remind: Fact = { ...own, dueDay: step.dueDay, check: 1, toRoleHolderId: step.seatId ?? heldSeat(state, step.roleId) };
  if (today >= remind.dueDay && !stored(c, remind)) out.push(dueOf(c, remind));
  const days = state.rules.escalationDays;
  const second: Fact = { ...own, dueDay: step.dueDay + days, check: 2 };
  if (days > 0 && step.seatId === null && today >= second.dueDay && !stored(c, second)) {
    const to = lateSeat(step, state.seats, state.approvals.roles, { councils: state.approvals.councils });
    if (to !== null) out.push(dueOf(c, { ...second, toRoleHolderId: to.id }));
  }
  return out;
}

/** What falls due on the run that is waiting for approvals. A council that is gone leaves a role step. */
function runDues(c: ReducedCase, state: State, today: number): Due[] {
  const run = c.approvals;
  if (!run || run.done) return [];
  if (run.parallel === true) return parallelDues(c, run, state, today);
  const step = currentStep(run);
  if (step === null || step.dueDay === null) return [];
  const dated: DatedStep = { ...step, dueDay: step.dueDay };
  const council = step.kind === "council" ? state.approvals.councils.find((k) => k.id === step.councilId) : undefined;
  return council !== undefined ? meetingDues(c, run, council, dated, today) : holderDues(c, run, dated, state, today);
}

export const approvalDues: (state: State, today: number, above: SeatAbove) => Due[] = (state, today) => {
  if (state.clock.mode !== "workdays") return [];
  return [
    ...state.cases.flatMap((c) => reviewDues(c, state, today)),
    ...state.cases.flatMap((c) => stepDues(c, state, today)),
    ...state.cases.flatMap((c) => runDues(c, state, today)),
  ];
};
