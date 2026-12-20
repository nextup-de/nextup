import { nextMove } from "@/features/projects/selectors";
import type { ReducedProject } from "@/features/projects/types";
import { moveLabel } from "@/features/projects/views";
import type { Locale, T } from "@/i18n";

/** The next thing that happens to a project, as one short line: the move for its lead, where it stands for everyone else. */
export function nextLine(p: ReducedProject, day: number, f: (d: number) => string, lead: boolean, t: T, locale: Locale): string {
  const move = nextMove(p, day);
  if (move && lead) return moveLabel(move, locale);
  if (p.status === "planning") return p.baseline ? t("projects.nextPlanningReady") : t("projects.nextPlanningBaseline");
  if (p.status === "running") {
    const counted = p.steps.filter((s) => !s.dropped); // D31: a dropped step counts in no total
    const done = counted.filter((s) => s.column === "done").length;
    return counted.length ? t("projects.stepsDoneOf", { done, total: counted.length }) : t("projects.nextRunningNoSteps");
  }
  if (p.status === "measured") return p.rewardDue ? t("projects.nextMeasuredReward") : t("projects.nextMeasured");
  if (p.status === "measuring") {
    const c = p.checks.find((x) => !x.measured);
    return c ? t("projects.nextCheckOpens", { check: c.check, day: f(c.opensDay) }) : t("projects.nextMeasuring");
  }
  if (p.status === "stopped") return p.stopped?.why ? t("projects.nextStoppedWhy", { why: p.stopped.why }) : t("projects.nextStopped");
  if (p.status === "recognised") return p.claimed ? t("projects.nextRecognisedClaimed") : t("projects.nextRecognised");
  return t("projects.nextClosed");
}
