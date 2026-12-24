// 'Yes, if approved' (case.provisional): the steps the run asks, worked out by the server. Three kinds: a returned idea sent again, a supplement
// (the approvals a decided case still lacks) and a new run. Of the client's list only what the desk added by hand counts.
import { nameApprovers } from "@/features/approvals/approvers";
import { unmetApprovals } from "@/features/approvals/rights";
import { approvalsFor } from "@/features/approvals/rules";
import { returnedRun, stepDueDay } from "@/features/approvals/steps";
import { APPROVER_REMIND_DAYS, type ApprovalStepInput } from "@/features/approvals/types";
import type { EventPayload } from "@/features/cases/events";
import type { ReducedCase } from "@/features/cases/reducer";
import { refuse, type AppendCtx, type AppendHook } from "./shared";

/** Whom a run asks and which role decides it, or the refusal. */
type RunPlan = { steps: ApprovalStepInput[]; decidingRoleId: string | null } | { refused: AppendHook };

export function prepareRun(c: AppendCtx, kase: ReducedCase): AppendHook {
  if (c.payload.resend === true) return sendAgain(c, kase);
  const supplement = c.payload.supplement === true;
  const plan = supplement ? missingSteps(c, kase) : newSteps(c, kase);
  if ("refused" in plan) return plan.refused;
  return { ok: true, payload: supplement ? supplementPayload(c, kase, plan) : parallelPayload(c, kase, plan) };
}

/**
 * Send again (decision B, 16 Nov 2026): the raiser restarts the approval among the same named approvers, each asked afresh. Nothing else of the
 * client's payload counts; mayAppend checked it is the raiser's returned idea.
 */
function sendAgain(c: AppendCtx, kase: ReducedCase): AppendHook {
  const last = returnedRun(kase);
  if (last === null) return refuse(c, "approvals.permNotReturned");
  const again = last.steps.map(({ kind, roleId, councilId, userId, byHand, coversUpToEur }): ApprovalStepInput => ({
    kind,
    ...(roleId !== undefined ? { roleId } : {}),
    ...(councilId !== undefined ? { councilId } : {}),
    ...(userId !== undefined ? { userId } : {}),
    ...(byHand !== undefined ? { byHand } : {}),
    ...(coversUpToEur !== undefined ? { coversUpToEur } : {}),
  }));
  return { ok: true, payload: { resend: true, parallel: true, approvals: again, stepDueDay: c.state.day + APPROVER_REMIND_DAYS } };
}

/** The approvals a decided case still lacks, exactly; the opening run's deciding role stays the run's. */
function missingSteps(c: AppendCtx, kase: ReducedCase): RunPlan {
  const steps = unmetApprovals(kase, c.state).missing;
  if (steps.length === 0) return { refused: refuse(c, "approvals.permNotProvisional") };
  const runs = [...kase.approvalRuns, ...(kase.approvals ? [kase.approvals] : [])];
  return { steps, decidingRoleId: runs.find((r) => r.runId === kase.openingRunId)?.decidingRoleId ?? null };
}

/** The rules for this desk, route and cost, then the roles and the people the desk added by hand. */
function newSteps(c: AppendCtx, kase: ReducedCase): RunPlan {
  const { state } = c;
  const config = state.approvals;
  const decidingRoleId = kase.assigneeRoleId;
  const rules = approvalsFor({
    config, roles: config.roles, fastLaneEur: state.rules.fastLaneEur, decidingRoleId, routeKey: kase.routeId, costEur: kase.cost?.eur ?? null,
    byHand: addedByHand(c.payload, "role", "roleId"),
  });
  // Of the people only their user ids count; nameApprovers keeps those who hold a seat.
  const people = addedByHand(c.payload, "person", "userId");
  // Each step counts through the person who heads it, at most three people, never the decider or the raiser (decisions A and D).
  const steps = nameApprovers({ steps: rules, people, seats: state.seats, config, exclude: [c.viewer.userId, kase.fromUserId] });
  if (steps.length > 0) return { steps, decidingRoleId };
  return { refused: refuse(c, rules.length === 0 && people.length === 0 ? "approvals.permNotProvisional" : "approvals.permNoApprovers") };
}

/** The ids of one kind in the client's list that the desk added by hand; whatever is not well formed is left out. */
function addedByHand(payload: EventPayload, kind: "role" | "person", field: "roleId" | "userId"): string[] {
  return (Array.isArray(payload.approvals) ? payload.approvals : [])
    .filter((a) => a !== null && typeof a === "object" && a.kind === kind && a.byHand === true && typeof a[field] === "string")
    .map((a) => a[field] as string);
}

type Steps = Exclude<RunPlan, { refused: AppendHook }>;

/**
 * A parallel run asks every approver at once; each gets one reminder APPROVER_REMIND_DAYS working days later.
 * A join names an existing project of the company; a new draft names the id the page minted for it (mayAppend checks it is a project id and that a join
 * is the decider's to make, and the reducer opens it).
 */
function parallelPayload(c: AppendCtx, kase: ReducedCase, { steps, decidingRoleId }: Steps): EventPayload {
  const payload: EventPayload = {
    ...c.payload, approvals: steps, stepDueDay: c.state.day + APPROVER_REMIND_DAYS, costEur: kase.cost?.eur ?? null, decidingRoleId, parallel: true,
  };
  delete payload.resend;
  return payload;
}

/**
 * A supplement stays an old, sequential run: it asks for what a started decision still lacks. It opens and joins nothing: it asks for the draft its
 * decision already opened.
 */
function supplementPayload(c: AppendCtx, kase: ReducedCase, { steps, decidingRoleId }: Steps): EventPayload {
  const payload: EventPayload = {
    ...c.payload, approvals: steps, stepDueDay: stepDueDay(steps[0], c.state.day, c.state.approvals), costEur: kase.cost?.eur ?? null, decidingRoleId,
  };
  delete payload.parallel;
  delete payload.resend;
  delete payload.projectId;
  return payload;
}
