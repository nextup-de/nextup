// The case area of the clock: what falls due on a case. Loops are added here and kinds in features/clock/kinds/case.ts, never in
// a composer; what each of them looks at is in ../case.
import type { State } from "@/features/cases/reducer";
import { appealDues, revisitDue } from "@/features/due/case/after-no";
import type { ReducedCase } from "@/features/due/case/cycle";
import { answerDues, vacantDeskDue } from "@/features/due/case/deadline";
import { questionDue, triageDue, viewDue } from "@/features/due/case/waiting";
import type { Due, SeatAbove } from "@/features/clock/due";

/**
 * Company values the reduced State does not carry; the scheduler passes them from the company's seed. A caller without a company
 * (a unit test) passes none: the answer length is then the reducer's own default and a gone route has no fallback desk.
 */
export type CaseClockExtra = {
  /** The company's answer length in working days (seed.promiseDays): a second look is due this long after it was asked. */
  promiseDays?: number;
  /**
   * The fallback desk of the company's org chart (features/company/fallback-seat.ts): where a revisit goes when its route
   * is gone; null when there is none.
   */
  fallbackSeatId?: string | null;
};
/** The reducer's answer length when a company has none (reducer.ts). */
const DEFAULT_PROMISE_DAYS = 5;

/** True for the Dues that go behind every fact: the hand-overs, the unanswered return and the revisit (they are events, not facts). */
export const caseAfterFacts = (d: Due): boolean => d.kind === "handover" || d.kind === "unanswered" || d.kind === "revisit";

/** Everything that falls due on a case: one concern after the other over all cases, in this order. */
export function caseDues(state: State, today: number, above: SeatAbove, extra: CaseClockExtra = {}): Due[] {
  const { promiseDays = DEFAULT_PROMISE_DAYS, fallbackSeatId = null } = extra;
  const each = (due: (c: ReducedCase) => Due | Due[] | null): Due[] => state.cases.flatMap((c) => due(c) ?? []);
  return [
    ...each((c) => answerDues(state, c, today, above)),
    ...each((c) => vacantDeskDue(state, c, above)),
    ...each((c) => triageDue(c, today)),
    ...each((c) => questionDue(c, today, state.rules.questionDays)),
    ...each((c) => revisitDue(state, c, today, fallbackSeatId)),
    ...each((c) => appealDues(state, c, today, above, promiseDays)),
    ...each((c) => viewDue(c, today)),
  ];
}
