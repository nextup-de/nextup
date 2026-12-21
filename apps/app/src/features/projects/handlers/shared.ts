// What the project handlers share: the event as they get it, and what they keep beside a project while the log replays.
import type { CaseEvent, EventPayload } from "@/features/cases/events";
import type { LoopRules } from "@/features/loop/rules";
import type { ReducedProject, Step } from "../types";

/**
 * One project event as a handler gets it: the payload (never missing), the whole day, whether the project still runs (not stopped),
 * whether a system actor wrote it (only the Jira sync may link a milestone to a version or mark a write pending, plan JSY D9), and the
 * company's loop rules. The caller adds the event to the project's history after the handler, whatever the handler did.
 */
type ProjectEv = { ev: CaseEvent; pl: EventPayload; d: number; live: boolean; bySync: boolean; rules: LoopRules };
export type ProjectHandler = (p: ReducedProject, x: ProjectEv) => void;

/**
 * What a draft needs beyond its public fields, derived from the log as it replays (never from today's day): the event
 * that asked the lead, the day the lead took it, a start day the seat above moved it to, and where in the project's
 * history the lead last changed (an escalation or a moved day before that no longer counts). Kept beside the project,
 * so the reduced shape has no field for it.
 */
export type DraftFacts = { askId: string | null; takenDay: number | null; movedStart: number | null; movedAt: number; reassignedAt: number };
const draftFacts = new WeakMap<ReducedProject, DraftFacts>();
export const factsOf = (p: ReducedProject): DraftFacts => {
  let f = draftFacts.get(p);
  if (!f) draftFacts.set(p, (f = { askId: null, takenDay: null, movedStart: null, movedAt: -1, reassignedAt: -1 }));
  return f;
};
/** Template steps nobody moved, edited or linked: the ones a changed template may swap (Q5.5). */
export const touchedSteps = new WeakSet<Step>();
