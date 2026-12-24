// What the Overview's pulse card says in words: the result line, the steps line, how the project stands and the time left.
import type { OverviewHealth, overviewFacts } from "@/features/projects/overview-view";
import type { ReducedProject } from "@/features/projects/types";
import { euros, fmtNumber, movement, verdictWord } from "@/features/projects/views";
import type { Locale, T } from "@/i18n";
import type { useFormat } from "@/i18n/client";
import { nextLine } from "../../nextLine";

type Say = { t: T; locale: Locale; day: number; f: (day: number) => string };

/** `stands`: no number yet, so the line says where the project stands instead. Null: nothing to say, so no result is shown (DESIGN_RULES §2). */
export function resultOf(p: ReducedProject, say: Say): { line: string; stands: boolean } | null {
  const { t, locale } = say;
  if (p.reward) return { line: rewardLine(p.reward, say), stands: false };
  const latest = p.measures.filter((m) => !m.sentBack).at(-1);
  if (latest) {
    const verdict = latest.confirmed ? " · " + verdictWord(latest.verdict, locale) : "";
    return { line: movement(p.baseline, latest, locale) + verdict, stands: false };
  }
  // Past running with no number yet, the result says where the project stands ("90-day check opens 5 Jan", "Stopped").
  if (p.status !== "planning" && p.status !== "running") return { line: nextLine(p, say.day, say.f, false, t, locale), stands: true };
  if (!p.baseline) return null;
  if (p.baseline.none) return { line: t("projects.noNumberPossible"), stands: false };
  return { line: fmtNumber(p.baseline.value, locale) + (p.baseline.unit ? " " + p.baseline.unit : ""), stands: false };
}

function rewardLine(reward: NonNullable<ReducedProject["reward"]>, { t, locale }: Say): string {
  if (reward.amount !== null) return euros(reward.amount, locale);
  return reward.rule === "thanks" ? t("projects.ruleThanks") : reward.rule;
}

export function stepsLineOf(columns: ReturnType<typeof overviewFacts>["columns"], total: number, noSteps: boolean, allDone: boolean, t: T): string {
  if (noSteps) return t("projectHub.overviewNoSteps");
  return allDone ? t("projectHub.overviewAllDone", { count: columns.done }) : t("projects.stepsDoneOf", { done: columns.done, total });
}

export const healthWordOf = (tone: OverviewHealth["tone"], t: T): string =>
  ({ ok: t("projectHub.overviewOnTrack"), attention: t("projectHub.overviewNeedsAttention"), late: t("projectHub.overviewBehind") })[tone];

/** The head already names the done-by date; here only what is left of it (DESIGN_RULES §9, one fact once). */
export function timeLeftOf(daysLeft: number | null, t: T, fmt: ReturnType<typeof useFormat>): string | null {
  if (daysLeft === null) return null;
  if (daysLeft === 0) return t("projectHub.overviewDueToday");
  return daysLeft > 0 ? t("projectHub.overviewDaysLeft", { days: fmt.days(daysLeft) }) : t("projectHub.overviewDaysLate", { days: fmt.days(-daysLeft) });
}
