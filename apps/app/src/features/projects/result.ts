// What a result needs that more than one place asks. Pure: a project and the loop rules in, an answer out. The one
// place that knows when a reward is possible, which baseline waits for a second person, and which steps are still open.
import { usersOfRole, type Me } from "@/features/auth/identity";
import type { State } from "@/features/cases/reducer";
import { REWARD_REMIND_DAYS } from "@/features/clock/kinds/project";
import type { LoopRules } from "@/features/loop/rules";
import type { ReducedProject, Step } from "./types";

/** The Done sheet's reason for a dropped step: 1 to this many characters. */
export const DROP_WHY_MAX = 400;
/** The reason for sending a result back: 1 to this many characters. */
export const QUESTION_WHY_MAX = 400;
/** The text of an 'ask the sponsor': 1 to this many characters. */
export const HELP_TEXT_MAX = 1000;

/** Can this company pay out a reward at all: it measures, recognises and has a reward rule. */
export const rewardPossible = (rules: Pick<LoopRules, "measure" | "recognition" | "reward">): boolean =>
  rules.measure && rules.recognition && rules.reward.kind !== "none";

/** A baseline number that waits for a second person before the start: planning, a number baseline, a reward possible, not confirmed yet. */
export const baselineNeedsConfirm = (p: Pick<ReducedProject, "status" | "baseline">, rules: Pick<LoopRules, "measure" | "recognition" | "reward">): boolean =>
  p.status === "planning" && p.baseline !== null && !p.baseline.none && rewardPossible(rules) && !p.baseline.confirmed;

/**
 * May this person confirm the baseline that waits: the accepted sponsor, or a holder of the route's deputy role; a manager only when
 * the project has no accepted sponsor and no holder of the deputy role may confirm. Never the lead, never who typed the baseline.
 * The server's rule for the event is onBaselineConfirmed (permissions.ts); both give the same answer.
 */
export function mayConfirmBaseline(p: ReducedProject, state: Pick<State, "rules" | "routes" | "seats">, me: Me, isManager: boolean): boolean {
  if (me.userId === null || !baselineNeedsConfirm(p, state.rules)) return false;
  const typedBy = p.baseline?.byUserId ?? null;
  if (me.userId === p.leadUserId || me.userId === typedBy) return false;
  const sponsor = p.sponsorUserId !== null && p.sponsorUserId !== p.leadUserId ? p.sponsorUserId : null;
  const deputyRole = state.routes.find((r) => r.id === p.routeId)?.deputyRoleId ?? null;
  if (me.userId === sponsor) return true;
  if (deputyRole !== null && me.roleIds.includes(deputyRole)) return true;
  const deputyCould = deputyRole !== null && usersOfRole(state.seats, deputyRole).some((id) => id !== p.leadUserId && id !== typedBy);
  return isManager && sponsor === null && !deputyCould;
}

/** The day recognition is due: REWARD_REMIND_DAYS after the reward became due, while it is; else null. */
export const recognitionDueDay = (p: Pick<ReducedProject, "rewardDue" | "rewardDueDay">): number | null =>
  p.rewardDue && p.rewardDueDay !== null ? p.rewardDueDay + REWARD_REMIND_DAYS : null;

/** The steps still to do: not in Done and not dropped. */
export const openStepsOf = (p: Pick<ReducedProject, "steps">): Step[] => p.steps.filter((s) => s.column !== "done" && !s.dropped);

/**
 * Does an event that names a revision (a confirmation, a questioning, a re-entry) mean the one that stands now? A missing name is every
 * event stored before revisions had names: it meant the revision that stood when it was written, so it always matches. A name that differs belongs to a
 * replaced revision and never confirms its replacement. `current` is Baseline.eventId or Measure.eventId.
 */
export const revisionMatches = (named: string | undefined, current: string | null | undefined): boolean => named === undefined || named === (current ?? undefined);
