// What has fallen due, as facts still to be stored. Pure: state and today in, a list out.
// The scheduler appends one clock.due event per Due; the reducer reads those events.
// Demo companies get nothing: their reducer escalates at render time.
// One file per area under kinds/ holds the loops, features/clock/kinds the area's kinds and limits; this file composes them.
import type { State } from "@/features/cases/reducer";
import type { Due, SeatAbove } from "@/features/clock/due";
import { agentAfterFacts, agentDues } from "./kinds/agent";
import { approvalAfterFacts, approvalDues } from "./kinds/approval";
import { caseAfterFacts, caseDues, type CaseClockExtra } from "./kinds/case";
import { overloadAfterFacts, overloadDues } from "./kinds/overload";
import { projectAfterFacts, projectDues } from "./kinds/project";

/**
 * Composer (docs/process/README.md): a phase adds kinds and loops to its file under kinds/, never here.
 * Each area lists its Dues in its own loop order; the ones an area marks as going after every fact (the events
 * the scheduler writes: hand-overs, the unanswered return, the lapses) are moved behind all others, stably.
 */
export function dueNow(state: State, today: number, above: SeatAbove = () => null, extra?: CaseClockExtra): Due[] {
  if (state.clock.mode !== "workdays") return [];
  const all = [...caseDues(state, today, above, extra), ...projectDues(state, today, above), ...agentDues(state, today, above), ...approvalDues(state, today, above), ...overloadDues(state, today, above)];
  const after = (d: Due) => caseAfterFacts(d) || projectAfterFacts(d) || agentAfterFacts(d) || approvalAfterFacts(d) || overloadAfterFacts(d);
  return [...all.filter((d) => !after(d)), ...all.filter(after)];
}
