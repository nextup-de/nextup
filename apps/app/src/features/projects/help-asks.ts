// A lead's asks for help with a step: who they went to, and when they stopped waiting. Derived once the log is replayed.
import type { SeatRow } from "@/features/auth/identity";
import type { CaseEvent } from "@/features/cases/events";
import type { HelpAsk, ReducedProject } from "./types";

/** The day the project stopped running, for an ask that was still open then. */
const stoppedRunningDay = (p: ReducedProject, day: number): number => p.stopped?.day ?? p.doneDay ?? p.reward?.day ?? day;

/** The day the step was taken off the board; today when no event says so. */
const stepRemovedDay = (p: ReducedProject, stepId: string, day: number): number =>
  p.history.find((e) => e.type === "project.step.edited" && e.payload.stepId === stepId && e.payload.removed)?.day ?? day;

/** The day the ask had nothing left to wait for: its step is removed, dropped or done, or the project no longer runs. */
function endedDay(p: ReducedProject, ask: HelpAsk, day: number): number | undefined {
  const step = p.steps.find((x) => x.id === ask.stepId);
  if (!step) return stepRemovedDay(p, ask.stepId, day);
  if (step.dropped) return step.dropped.day;
  if (step.column === "done") return step.doneDay ?? day;
  return p.status === "running" ? undefined : stoppedRunningDay(p, day);
}

/** The day of the asked person's next comment: the sponsor's, or that of a holder of a seat of the role that was asked. */
function answeredDay(p: ReducedProject, ask: HelpAsk, seats: readonly SeatRow[]): number | undefined {
  const holdsAskedRole = (userId: string) => ask.toRoleId !== null && seats.some((s) => s.roleId === ask.toRoleId && s.userId === userId);
  const byAsked = (e: CaseEvent) => e.actorUserId != null && (e.actorUserId === ask.toUserId || holdsAskedRole(e.actorUserId));
  const askedAt = p.history.findIndex((e) => e.id === ask.id);
  return p.history.find((e, i) => i > askedAt && e.type === "project.commented" && byAsked(e))?.day;
}

/**
 * The help asks of a project once its log is replayed. An ask with no sponsor goes to a role: the route's owner role, or the
 * deputy's when the lead holds the owner seat (`roleId`, the same rule the stalled escalation uses; no route, no role). It is
 * answered by the asked person's next project.commented in the log's order, and it stops waiting when its step is done, dropped
 * or removed, or the project is no longer running.
 */
export function finishHelpAsks(p: ReducedProject, roleId: string | null, seats: readonly SeatRow[], day: number): void {
  for (const ask of p.helpAsks) {
    ask.toRoleId = ask.toUserId === null ? roleId : null;
    const days = [answeredDay(p, ask, seats), endedDay(p, ask, day)].filter((x): x is number => x !== undefined);
    ask.answeredDay = days.length > 0 ? Math.min(...days) : null;
  }
}
