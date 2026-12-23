// The log rows one accepted answer writes: the answer itself, and what system:approvals decides on it.
import { stepDueDay } from "@/features/approvals/steps";
import type { ApprovalStep, CaseApprovals } from "@/features/approvals/types";
import type { EventPayload } from "@/features/cases/events";
import type { State } from "@/features/cases/reducer";
import type { NewRow } from "@/lib/db/case-lock";
import type { ApprovalAnswerInput } from "./answer";

const SYSTEM = { actor: "system:approvals", source: "approvals" } as const;

/** What the answer decides the case as: the final yes, or the no of a run that is not parallel; null while the run goes on. */
export type Settled = "yes" | "no" | null;

const isYes = (s: string): boolean => s === "yes" || s === "conditions";

/** A parallel run finishes with the yes of the last approver still waiting: every other step said yes already (decision P5 as changed on 16 Nov 2026). */
function finishesRun(run: CaseApprovals, step: ApprovalStep): boolean {
  if (run.parallel === true) return run.steps.every((s) => s === step || isYes(s.state));
  return run.steps.indexOf(step) === run.steps.length - 1;
}

export function settledBy(answer: ApprovalAnswerInput["approvalAnswer"], run: CaseApprovals, step: ApprovalStep): Settled {
  // A parallel run's no decides nothing: the reducer returns the idea to its raiser, who may change it and send it again.
  if (answer === "no") return run.parallel === true ? null : "no";
  return isYes(answer) && finishesRun(run, step) ? "yes" : null;
}

/** The due day of the step that waits next: the next step's, the same step's again after a send-back; none after the last yes or a no. */
function nextDueDay(answer: ApprovalAnswerInput["approvalAnswer"], run: CaseApprovals, step: ApprovalStep, state: State): number | null {
  if (answer === "back") return stepDueDay(step, state.day, state.approvals);
  const next = run.parallel === true ? undefined : run.steps[run.steps.indexOf(step) + 1];
  return isYes(answer) && next ? stepDueDay(next, state.day, state.approvals) : null;
}

/** The optional fields of a reasoned no, each only when it was sent. */
const noDetails = ({ changeIf, revisitDay, duplicateOf }: ApprovalAnswerInput): EventPayload => ({
  ...(changeIf !== undefined ? { changeIf } : {}), ...(revisitDay !== undefined ? { revisitDay } : {}), ...(duplicateOf !== undefined ? { duplicateOf } : {}),
});

/** The payload of case.approval. */
export function answerPayload(input: ApprovalAnswerInput, run: CaseApprovals, step: ApprovalStep, state: State): EventPayload {
  const answer = input.approvalAnswer;
  return {
    runId: run.runId, stepId: step.id, dueRev: step.dueRev, step: run.steps.indexOf(step), approvalAnswer: answer,
    nextStepDueDay: nextDueDay(answer, run, step, state),
    ...(input.reason !== undefined ? { reason: input.reason.trim() } : {}),
    ...(answer === "conditions" ? { conditions: (input.conditions ?? "").trim() } : {}),
    ...(input.present !== undefined ? { present: input.present } : {}),
    ...(answer === "no" && run.parallel !== true ? { category: input.category, ...noDetails(input) } : {}),
  };
}

/**
 * The decision, for the run that decides the case: one key per run, so a second write of it cannot happen. A supplement decides nothing.
 * A refused new draft is stopped and stays archived; a join touches nothing of the project it asked to join.
 */
export function settleRows(caseId: string, input: ApprovalAnswerInput, run: CaseApprovals, settled: Settled): NewRow[] {
  if (run.supplement || settled === null) return [];
  const { runId, projectId } = run;
  const decided = { ...SYSTEM, type: "case.decided", targetId: caseId } as const;
  if (settled === "yes") {
    const payload: EventPayload = { answer: "yes", ...(projectId !== null ? { projectId } : {}) };
    return [{ ...decided, id: `e_approvals_${runId}`, payload, idemKey: `approvals:${runId}` }];
  }
  const reason = (input.reason ?? "").trim();
  const payload: EventPayload = { answer: "no", category: input.category, reason, ...noDetails(input) };
  const no: NewRow = { ...decided, id: `e_approvals_no_${runId}`, payload, idemKey: `approvals-no:${runId}` };
  if (!run.opened || projectId === null) return [no];
  const stop: NewRow = {
    ...SYSTEM, id: `e_approvals_stop_${runId}`, type: "project.stopped", targetId: projectId, payload: { why: reason }, idemKey: `approvals-stop:${runId}`,
  };
  return [no, stop];
}
