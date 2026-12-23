// When a project last moved. The quiet and stalled clocks read it, and a standing stalled escalation ends with it.
import type { CaseEventType } from "@/features/cases/events";
import type { ReducedProject } from "./types";

/** The events that count as the project moving: the quiet and stalled clocks start over after each of them. */
const ACTIVITY_TYPES: ReadonlySet<CaseEventType> = new Set<CaseEventType>([
  "project.step.added", "project.step.moved", "project.step.edited", "project.update",
  "project.resumed", "project.handed", "project.lead.changed",
]);

/**
 * What ends a standing stalled escalation: activity, a new done-by date, a pause (a new lead is an activity above).
 * Done and stop end the running status itself.
 */
export const STALLED_ENDERS: ReadonlySet<CaseEventType> = new Set<CaseEventType>([
  ...ACTIVITY_TYPES, "project.doneby.moved", "project.paused",
]);

/**
 * The latest day of the project moving; null before it starts. A pause ends by itself once the day is past pausedUntil; the
 * field is kept as it is (paused means day <= pausedUntil), so the clock reads the end from it and from the history (pauseEndedDay).
 */
export function lastActivityDay(p: ReducedProject): number | null {
  if (p.startedDay === null) return null;
  return p.history.reduce((latest, e) => (ACTIVITY_TYPES.has(e.type) ? Math.max(latest, e.day | 0) : latest), p.startedDay);
}
