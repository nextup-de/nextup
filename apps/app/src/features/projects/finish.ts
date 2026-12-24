// What a project is once every event of its log is applied: its checks, status, result, dates and escalation.
// All derived, nothing stored; reduce.ts applies the events.
import type { SeatRow } from "@/features/auth/identity";
import { DONE_BY_DEFAULT_DAYS } from "@/features/clock/kinds/project";
import type { Route } from "@/features/company/types";
import type { LoopRules } from "@/features/loop/rules";
import { lastActivityDay } from "./activity";
import { joinConditionsToBrief } from "./conditions";
import { deskAbove, escalationOf } from "./escalation";
import { factsOf, type DraftFacts } from "./handlers/shared";
import { finishHelpAsks } from "./help-asks";
import type { ProjectBook } from "./reduce";
import type { CheckDue, ReducedProject } from "./types";

type Finish = {
  day: number;
  promise: number;
  rules: LoopRules;
  projectStartDays?: number;
  routeOf: (id: string | null) => Route | null;
  seats?: readonly SeatRow[];
  workdays?: boolean;
};

/** The project has a number to compare with, and the company measures. */
const isCounted = (p: ReducedProject, rules: LoopRules): boolean => p.baseline !== null && !p.baseline.none && rules.measure;

/** One check after done. A number that was sent back counts as not measured; it is due again `promise` working days after the latest questioning. */
function checkDue(p: ReducedProject, check: number, doneDay: number, day: number, promise: number): CheckDue {
  const opensDay = doneDay + check;
  const measured = p.measures.some((m) => m.check === check && !m.sentBack);
  const back = p.measures.find((m) => m.check === check && m.sentBack)?.questions.at(-1);
  const dueDay = Math.max(opensDay + promise, back ? back.day + promise : 0);
  return { check, opensDay, dueDay, measured, late: !measured && day > dueDay };
}

function checksOf(p: ReducedProject, day: number, promise: number, rules: LoopRules): CheckDue[] {
  const { doneDay } = p;
  if (doneDay === null || !isCounted(p, rules)) return [];
  return rules.measureDays.map((check) => checkDue(p, check, doneDay, day, promise));
}

function statusOf(p: ReducedProject): ReducedProject["status"] {
  if (p.stopped) return "stopped";
  if (p.reward) return "recognised";
  if (p.doneDay !== null) return p.checks.every((c) => c.measured) ? "measured" : "measuring";
  return p.startedDay !== null ? "running" : "planning";
}

/** The verdict, whether a reward is due since when, and whether the project is closed. */
function finishResult(p: ReducedProject, rules: LoopRules): void {
  // The latest result that stands: a number sent back is not one.
  const last = p.measures.findLast((m) => !m.sentBack);
  const notMeasured = p.doneDay !== null && !isCounted(p, rules) ? "not measured" : null;
  p.verdict = rules.measure ? last?.verdict ?? notMeasured : null;

  // A reward falls due only on a confirmed latest measure with verdict better.
  const confirmed = rules.measure && last?.confirmed ? last : null;
  const givesRewards = rules.recognition && rules.reward.kind !== "none";
  p.rewardDue = p.status === "measured" && givesRewards && confirmed?.verdict === "better";
  // The day the confirmation made the reward due: the later of the result's day and its confirmation's.
  p.rewardDueDay = p.rewardDue && last ? Math.max(last.day, last.confirmedDay ?? last.day) : null;

  const noRewardPossible = !givesRewards || !rules.measure || (confirmed !== null && confirmed.verdict !== "better");
  // A project done without a baseline number is "not measured" and closes at done, also under a reward rule.
  const closedByMeasure = p.status === "measured" && (noRewardPossible || p.baseline?.none === true);
  p.closed = p.status === "stopped" || p.status === "recognised" || closedByMeasure;
}

/** The done-by date: the latest move, else the goal's, else the default after the start. */
function doneByOf(p: ReducedProject): number | null {
  if (p.startedDay === null) return null;
  return p.doneByMoves.at(-1)?.doneBy ?? p.goal?.doneBy ?? p.startedDay + DONE_BY_DEFAULT_DAYS;
}

/** A draft's planned start day: none while the lead has not taken it or it waits for approval. */
function draftStartDay(p: ReducedProject, draft: DraftFacts, projectStartDays: number): number | null {
  if (p.leadState !== "taken" || p.waitsForApproval || draft.takenDay === null) return null;
  return draft.movedStart ?? Math.max(draft.takenDay, p.approvalsPendingSince ?? draft.takenDay) + projectStartDays;
}

/** When the next move is due: a draft's start day, the start while planning, the open check while measuring. */
function dueDayOf(p: ReducedProject, isDraft: boolean, promise: number): number | null {
  if (isDraft) return p.startDay;
  if (p.status === "planning") return p.openedDay + promise;
  if (p.status === "measuring") return p.checks.find((c) => !c.measured)?.dueDay ?? null;
  return null;
}

/** Derived per project once every event is applied. The order matters: each part reads what the ones before it set. */
export function finishProjects(book: ProjectBook, options: Finish): ReducedProject[] {
  const { day, promise, rules, projectStartDays = rules.projectStartDays, routeOf, seats = [], workdays = false } = options;
  const list = book.order.map((id) => book.byId[id]);
  list.forEach((p, k) => {
    p.number = k + 1;
    p.checks = checksOf(p, day, promise, rules);
    p.status = statusOf(p);
    finishResult(p, rules);
    p.doneBy = doneByOf(p);
    p.lastActivityDay = lastActivityDay(p);
    joinConditionsToBrief(p);

    // A draft in planning has its planned start day; every other project counts from the day it opened.
    const draft = p.draft && p.status === "planning" ? factsOf(p) : null;
    if (draft) p.startDay = draftStartDay(p, draft, projectStartDays);
    p.dueDay = dueDayOf(p, draft !== null, promise);
    p.overdue = p.dueDay !== null && day > p.dueDay;

    const desk = deskAbove(p, routeOf(p.routeId), seats);
    finishHelpAsks(p, desk.toRoleId, seats, day);
    p.escalated = escalationOf(p, { seats, workdays, desk, draft });
  });
  return list;
}
