// The settle operation of review and approvals: the only writer of `case.approval` and of the system:approvals decision and stop. One answer
// of an approval step and, when it finishes the run, the decision it leads to are inserted in one database transaction under a per-case lock
// (lib/db/case-lock.ts), or not at all. The answer's event id is derived from the request id, so a retried request returns what it
// committed, even after the step's revision has moved on. What an answer may say is in approvals-settle/answer.ts, the rows it writes in
// approvals-settle/rows.ts.
//
// Not a "use server" module (review of 18 Dec 2026): settleApproval takes the company and the actor from its caller, so it must never be
// callable from a browser. The page's action is answerApprovalAction (server/actions/approvals.ts), which resolves both from the session.
import { meFor, type Actor } from "@/features/auth/identity";
import { mayAnswerStep } from "@/features/approvals/rights";
import { currentStep, openSteps } from "@/features/approvals/steps";
import type { ApprovalStep, CaseApprovals } from "@/features/approvals/types";
import type { EventLog } from "@/features/cases/events";
import { reduce, type ReducedCase, type State } from "@/features/cases/reducer";
import { createT, DEFAULT_LOCALE, type Locale, type T } from "@/i18n";
import { getDb } from "@/lib/db/client";
import { companySeed } from "@/lib/db/companies";
import { insertEventRows, withCaseLock } from "@/lib/db/case-lock";
import type { Tx } from "@/lib/db/integrations";
import { isUniqueClash } from "@/lib/db/unique";
import { checkAnswer, type ApprovalAnswerInput } from "./approvals-settle/answer";
import { answerPayload, settledBy, settleRows, type Settled } from "./approvals-settle/rows";

export type { ApprovalAnswerInput } from "./approvals-settle/answer";

/**
 * `settled`: what the answer decided the case as (the final yes, or the no); null while the run goes on. `duplicate`: a retry, read back from
 * the log.
 */
export type SettleResult =
  | { ok: true; duplicate: boolean; answer: ApprovalAnswerInput["approvalAnswer"]; settled: Settled }
  | { ok: false; error: string };

/** Who answers: the signed-in person, as the viewer resolves them. */
export type SettleActor = { userId: string; role: Actor["role"]; name: string; handle?: string | null };

/** Test hooks: `afterAnswer` runs after the answer is inserted and before the decision, inside the transaction; a throw there leaves nothing behind. */
export type SettleHooks = { afterAnswer?: (tx: Tx) => Promise<void>; locale?: Locale };

export const REQUEST_ID = /^[A-Za-z0-9_-]{1,100}$/;
const answerIdOf = (input: ApprovalAnswerInput) => `approval-answer:${input.requestId}`;

type Settling = { caseId: string; input: ApprovalAnswerInput; actor: SettleActor; t: T };
type OpenStep = { kase: ReducedCase; run: CaseApprovals; step: ApprovalStep };

const refuse = (error: string) => ({ ok: false, error }) as const;

/** A retry: the answer is in the log already. Its result is read back from there, never decided again. */
function committedAnswer(log: EventLog, state: State, { caseId, input }: Settling): SettleResult | null {
  const done = log.events.find((e) => e.id === answerIdOf(input));
  if (!done) return null;
  const kase = state.cases.find((c) => c.id === caseId);
  const run = [kase?.approvals, ...(kase?.approvalRuns ?? [])].find((r) => r != null && r.runId === done.payload.runId);
  const decided = run?.done && !run.supplement && !(run.parallel === true && run.outcome === "no");
  return { ok: true, duplicate: true, answer: done.payload.approvalAnswer ?? input.approvalAnswer, settled: decided ? run.outcome : null };
}

/** The step the answer is for: the one of the run and revision the form was opened for, still waiting; null when it moved on. */
function askedStep(run: CaseApprovals | null, input: ApprovalAnswerInput): { run: CaseApprovals; step: ApprovalStep } | null {
  if (run === null || run.done || run.runId !== input.runId) return null;
  // A parallel run takes the answer of any step still waiting; an old run only its current step's.
  const step = run.parallel === true ? openSteps(run).find((s) => s.id === input.stepId) : currentStep(run);
  return step && step.id === input.stepId && step.dueRev === input.dueRev ? { run, step } : null;
}

/** The step this person may answer now, or why they may not: the case, the step, the right to it, then the answer's own checks. */
function answerableStep(state: State, { caseId, input, actor, t }: Settling): OpenStep | { ok: false; error: string } {
  const kase = state.cases.find((c) => c.id === caseId);
  if (!kase) return refuse(t("cases.permNoCase"));
  const asked = askedStep(kase.approvals, input);
  if (asked === null) return refuse(t("approvals.permStaleStep"));
  const { run, step } = asked;
  const who: Actor = { role: actor.role, userId: actor.userId, me: meFor(actor.userId, state.seats), name: actor.name, handle: actor.handle ?? null };
  if (!mayAnswerStep(who, kase, state, { runId: input.runId, stepId: input.stepId, dueRev: input.dueRev })) {
    if (actor.userId === run.deciderUserId) return refuse(t("approvals.permDeciderNoApprove"));
    return refuse(t(run.parallel === true ? "approvals.permNotYourStep" : "approvals.permStepHolder"));
  }
  const bad = checkAnswer(input, run, step, kase, state, t);
  return bad !== null ? refuse(bad) : { kase, run, step };
}

/**
 * Answers one step of the case's active approval run and settles what the answer decides, in one transaction under the case's lock. The page
 * calls answerApprovalAction; the database tests call this directly.
 *
 * First the request is looked up (`approval-answer:<requestId>`): a retry returns what was committed, whatever the step's revision is now.
 * Otherwise the log is reduced and the answer refused unless it is for the run and step revision the form was opened for (permStaleStep) and
 * the actor may answer that step (mayAnswerStep); then the answer's own checks. The answer is inserted; a yes that finishes the run adds
 * `case.decided` yes, a no `case.decided` no and, for a run that opened a new draft, `project.stopped`, as system:approvals with a key of
 * their own run. A supplement run decides nothing: the reducer ends it.
 */
export async function settleApproval(companyId: string, caseId: string, input: ApprovalAnswerInput, actor: SettleActor,
  hooks: SettleHooks = {}): Promise<SettleResult> {
  const t = createT(hooks.locale ?? DEFAULT_LOCALE);
  if (!REQUEST_ID.test(input.requestId)) return refuse(t("cases.actionBadEvent"));
  const company = await getDb().company.findUnique({ where: { id: companyId }, select: { id: true, seedJson: true, stage: true } });
  if (!company) return refuse(t("cases.permNoCase"));
  const seed = await companySeed(company);
  const settling: Settling = { caseId, input, actor, t };
  try {
    return await withCaseLock(companyId, seed, caseId, async (tx, log): Promise<SettleResult> => {
      const state = reduce(seed, log);
      const committed = committedAnswer(log, state, settling);
      if (committed) return committed;
      const open = answerableStep(state, settling);
      if ("error" in open) return open;
      const { run, step } = open;

      const payload = answerPayload(input, run, step, state);
      const row = { id: answerIdOf(input), type: "case.approval", actor: actor.name, actorUserId: actor.userId, targetId: caseId, payload } as const;
      await insertEventRows(tx, companyId, [row]);
      await hooks.afterAnswer?.(tx);

      const settled = settledBy(input.approvalAnswer, run, step);
      const system = settleRows(caseId, input, run, settled);
      if (system.length > 0) await insertEventRows(tx, companyId, system);
      return { ok: true, duplicate: false, answer: input.approvalAnswer, settled };
    });
  } catch (err) {
    // The same request id under another case, or a decision written twice: the primary key or the run's key says no.
    if (isUniqueClash(err)) return refuse(t("cases.actionBadEvent"));
    throw err;
  }
}
