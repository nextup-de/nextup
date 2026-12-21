// Approval runs (plan GAT, D21 to D23, D32, D33): the helpers the decision and approval handlers share.
import type { ApprovalStep, ApprovalStepInput, CaseApprovals } from "@/features/approvals/types";
import { openOrJoin } from "@/features/projects/reduce";
import type { ReducedProject } from "@/features/projects/types";
import type { CaseEvent } from "../events";
import type { ReducedCase } from "../reducer";
import type { ReduceCtx } from "./context";

export const stepDone = (st: ApprovalStep) => st.state === "yes" || st.state === "conditions";
/** The step waiting for an answer: the lowest one not yet yes or conditions. */
export const currentOf = (run: CaseApprovals): ApprovalStep | null => (run.done ? null : run.steps.find((st) => st.state === "pending") ?? null);
/** Who a step is named after in the conditions line: the role's title or the council's name, else whoever answered. */
export const approverOf = (ctx: ReduceCtx, st: ApprovalStep, by: string): string => {
  const name = st.kind === "council" ? ctx.seed.approvals?.councils.find((k) => k.id === st.councilId)?.name : ctx.seed.roles?.find((r) => r.id === st.roleId)?.title;
  return name || by;
};
/** A run that is over leaves the case's place for the next one and is kept in the history of runs (D32). */
export const finishRun = (c: ReducedCase, run: CaseApprovals, outcome: "yes" | "no") => {
  run.done = true;
  run.outcome = outcome;
  c.approvalRuns.push(run);
  c.approvals = null;
};
/** The steps of a new run: each pending, at revision 0; the server's due day on the first step, on every step of a parallel run (decision D). */
export const runSteps = (runId: string, steps: ApprovalStepInput[], dueDay: unknown, parallel: boolean): ApprovalStep[] =>
  steps.map((a, i): ApprovalStep => ({ ...a, id: `${runId}:${i}`, state: "pending", dueDay: (parallel || i === 0) && typeof dueDay === "number" ? dueDay : null, dueRev: 0, seatId: null, answers: [] }));
/**
 * The draft a parallel run opens with its last yes (decision P5 as changed on 16 Nov 2026: the draft exists only once every approver said yes): the first
 * decider's yes (their case.provisional) opens it or joins the project it named, as that yes would have, on the day of the final yes.
 */
export const openFromYes = (ctx: ReduceCtx, c: ReducedCase, run: CaseApprovals, ev: CaseEvent, source: Parameters<typeof openOrJoin>[2]): ReducedProject | null => {
  const yes = c.history.find((e) => e.id === (run.yesEventId ?? run.runId));
  if (!yes || run.projectId === null) return null;
  const joins = ctx.book.byId[run.projectId] !== undefined;
  return openOrJoin(ctx.book, { ...yes, day: ev.day, payload: { ...yes.payload, projectId: run.projectId, ...(joins ? {} : { draft: true }) } }, source);
};
