// The answer to an approval step as a person sends it, and what may be wrong with it that is not about the run: the form's fields, in the
// order a person fills them. Each check returns the first refusal, or null.
import { BACK_REASON_MIN, CONDITIONS_MAX, PRESENT_MAX, type CaseApprovals } from "@/features/approvals/types";
import {
  CHANGE_IF_MAX, NO_CATEGORIES, NOT_NOW_MAX_IN_ROW, REASON_MAX, REVISIT_MAX_AHEAD, revisitAllowed, revisitRequired, type NoCategory,
} from "@/features/cases/no";
import type { ReducedCase, State } from "@/features/cases/reducer";
import type { T } from "@/i18n";

/**
 * What a person sends when they answer an approval step. `runId`, `stepId` and `dueRev` are the ones the form was opened for; `requestId` is
 * minted once per submit.
 */
export type ApprovalAnswerInput = {
  runId: string;
  stepId: string;
  dueRev: number;
  approvalAnswer: "yes" | "conditions" | "back" | "no";
  reason?: string;
  conditions?: string;
  /** A council's answer: how many were present, 0 to 200; never who voted how. */
  present?: number;
  /** A no's fields, as the reasoned no has them. */
  category?: (typeof NO_CATEGORIES)[number];
  changeIf?: string;
  revisitDay?: number;
  duplicateOf?: string;
  requestId: string;
};

const validPresent = (n: number) => Number.isInteger(n) && n >= 0 && n <= PRESENT_MAX;

function checkConditions(input: ApprovalAnswerInput, t: T): string | null {
  if (input.approvalAnswer !== "conditions") return null;
  const { length } = (input.conditions ?? "").trim();
  return length < 1 || length > CONDITIONS_MAX ? t("approvals.permConditionsText") : null;
}

/** The working day the idea comes back: needed, allowed or not by the category, and within the range ahead. */
function checkRevisitDay(day: number | undefined, category: NoCategory, today: number, t: T): string | null {
  if (day === undefined) return revisitRequired(category) ? t("cases.permRevisitNeeded") : null;
  if (!revisitAllowed(category)) return t("cases.permRevisitNotAllowed");
  const inRange = Number.isInteger(day) && day > today && day <= today + REVISIT_MAX_AHEAD;
  return inRange ? null : t("cases.permRevisitRange", { n: REVISIT_MAX_AHEAD });
}

/** What the idea is a duplicate of: named for that category, and only for it. */
function checkDuplicate(target: string | undefined, category: NoCategory, caseId: string, t: T): string | null {
  if (category !== "duplicate") return target === undefined ? null : t("cases.permDuplicateNotAllowed");
  const named = typeof target === "string" && target.length >= 1 && target.length <= 64;
  return named && target !== caseId ? null : t("cases.permDuplicateTarget");
}

/** A reasoned no: a category, a reason of the company's fewest characters, what would make it a yes, the day it comes back. */
function checkReasonedNo(input: ApprovalAnswerInput, kase: ReducedCase, state: State, t: T): string | null {
  const category = input.category;
  if (category === undefined || !(NO_CATEGORIES as readonly string[]).includes(category)) return t("cases.permNoCategory");
  const min = state.rules.noReasonMin;
  const reason = input.reason ?? "";
  if (reason.trim().length < min) return t("cases.permNoReasonShort", { n: min });
  if (reason.length > REASON_MAX) return t("cases.permNoReasonLong", { n: REASON_MAX });
  if (input.changeIf !== undefined && input.changeIf.length > CHANGE_IF_MAX) return t("cases.permChangeIf", { n: CHANGE_IF_MAX });
  const badDay = checkRevisitDay(input.revisitDay, category, state.day, t);
  if (badDay !== null) return badDay;
  if (category === "not-now" && kase.notNowInRow >= NOT_NOW_MAX_IN_ROW) return t("cases.permNotNowLimit", { n: NOT_NOW_MAX_IN_ROW });
  return checkDuplicate(input.duplicateOf, category, kase.id, t);
}

/** An answer in an old run, one step after the other: a send-back needs a reason, a no is a reasoned no, only a council says who was present. */
function checkStepAnswer(input: ApprovalAnswerInput, step: { kind: string }, kase: ReducedCase, state: State, t: T): string | null {
  if (input.present !== undefined && (step.kind !== "council" || !validPresent(input.present))) return t("approvals.permPresent");
  const badConditions = checkConditions(input, t);
  if (badConditions !== null) return badConditions;
  if (input.approvalAnswer === "back" && (input.reason ?? "").trim().length < BACK_REASON_MIN) return t("approvals.permBackReason");
  return input.approvalAnswer === "no" ? checkReasonedNo(input, kase, state, t) : null;
}

/** A parallel run's no: only the reason the raiser gets back, of the company's fewest characters; no category, revisit day or duplicate. */
function checkParallelAnswer(input: ApprovalAnswerInput, t: T): string | null {
  // A parallel run has no send-back: one no returns the idea to its raiser instead.
  if (input.approvalAnswer === "back") return t("approvals.permNoSendBack");
  if (input.present !== undefined && !validPresent(input.present)) return t("approvals.permPresent");
  const badConditions = checkConditions(input, t);
  if (badConditions !== null || input.approvalAnswer !== "no") return badConditions;
  const { length } = (input.reason ?? "").trim();
  if (length < BACK_REASON_MIN) return t("approvals.permReturnReason", { n: BACK_REASON_MIN });
  return length > REASON_MAX ? t("cases.permNoReasonLong", { n: REASON_MAX }) : null;
}

/** The first refusal of an answer that is not about the run. */
export const checkAnswer = (
  input: ApprovalAnswerInput, run: CaseApprovals, step: { kind: string }, kase: ReducedCase, state: State, t: T,
): string | null => (run.parallel === true ? checkParallelAnswer(input, t) : checkStepAnswer(input, step, kase, state, t));
