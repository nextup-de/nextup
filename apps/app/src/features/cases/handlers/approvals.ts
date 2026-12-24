// Review, cost and approval runs: case.provisional, case.approval, case.reviewed, case.costed, and the clock's clock.due facts.
import { COST_BASIS_MAX, COST_EUR_MAX, type ApprovalStep, type ApprovalStepInput, type CaseApprovals } from "@/features/approvals/types";
import { returnedRun } from "@/features/approvals/steps";
import { addCondition } from "@/features/projects/conditions";
import { approvalGiven, openOrJoin, setWaitingForApproval } from "@/features/projects/reduce";
import { approverOf, currentOf, finishRun, runSteps } from "./approval-runs";
import type { ReducedCase } from "../reducer";
import { roleOfSeat, routeOf, type Handler, type ReduceCtx } from "./context";

/** What a case.provisional and a case.approval event is, as its handler gets it. */
type Entry = Parameters<Handler>[1];

/**
 * A yes that waits for approval starts a run whose id is this event's. The server stamped the steps, their limits, the first
 * due day, the deciding role and the cost into the event; nothing is read from the configuration here.
 */
const provisional: Handler = (ctx, entry) => {
  const { pl, target } = entry;
  const c = ctx.cases[target];
  const steps = Array.isArray(pl.approvals) ? pl.approvals : [];
  if (!c || c.withdrawn !== null || steps.length === 0) return;
  if (pl.resend === true) return sendAgain(c, entry, steps);
  if (c.approvals !== null || c.status === "merged") return;
  if (pl.supplement === true) askMissing(ctx, c, entry, steps);
  else askApproval(ctx, c, entry, steps);
};

/**
 * The raiser sends a returned idea again: a fresh parallel run among the approvers the server stamped, on the first decider's yes,
 * which still opens the draft once all of them say yes. The case stays off the desk; its clock stays stopped.
 */
function sendAgain(c: ReducedCase, { ev, pl, d }: Entry, steps: ApprovalStepInput[]) {
  const last = returnedRun(c);
  if (last === null) return;
  c.approvals = {
    runId: ev.id, deciderUserId: last.deciderUserId, decidingRoleId: last.decidingRoleId, since: d, projectId: last.projectId,
    opened: false, supplement: false, costEur: last.costEur, steps: runSteps(ev.id, steps, pl.stepDueDay, true),
    done: false, outcome: null, parallel: true, yesEventId: last.yesEventId ?? last.runId, returned: null,
  };
  c.history.push(ev);
}

/** A supplement asks what the decided case still lacks, for the draft it opened. It needs that draft, not started and not stopped. */
function askMissing(ctx: ReduceCtx, c: ReducedCase, entry: Entry, steps: ApprovalStepInput[]) {
  if (c.decided?.answer !== "yes") return;
  const project = ctx.book.byId[c.decided.projectId ?? ""];
  if (!project || project.stopped !== null || project.startedDay !== null) return;
  setWaitingForApproval(project, true);
  c.approvals = newRun(entry, steps, { projectId: project.id, opened: true, supplement: true, parallel: false });
  c.history.push(entry.ev);
}

/** The desk's own yes. The case leaves the desk and its promise clock stops until the run decides it. */
function askApproval(ctx: ReduceCtx, c: ReducedCase, entry: Entry, steps: ApprovalStepInput[]) {
  if (c.decided !== null) return;
  const { ev, pl, d } = entry;
  const named = typeof pl.projectId === "string" && pl.projectId !== "" ? pl.projectId : null;
  const joins = named !== null && ctx.book.byId[named] !== undefined;
  const projectId = named ?? `p_${ev.id}`;
  // A parallel run (decisions A to D) opens nothing now: the draft comes with the last yes (openFromYes).
  const parallel = pl.parallel === true;
  const opened = !joins && !parallel;
  if (opened) {
    // A new draft opens exactly as SET's yes with a draft does; the decider is the actor.
    const source = { id: c.id, from: c.from, fromUserId: c.fromUserId, routeId: c.routeId, title: c.title };
    openOrJoin(ctx.book, { ...ev, payload: { ...pl, projectId, draft: true } }, source);
    const project = ctx.book.byId[projectId];
    if (project) setWaitingForApproval(project, true);
  }
  c.approvals = newRun(entry, steps, { projectId, opened, supplement: false, parallel });
  if (c.read === null) c.read = d;
  if (c.pausedSince !== null) c.pausedDays += d - c.pausedSince;
  c.pausedSince = d;
  c.status = "approval";
  c.history.push(ev);
}

type RunKind = { projectId: string; opened: boolean; supplement: boolean; parallel: boolean };
const newRun = ({ ev, pl, d, uid }: Entry, steps: ApprovalStepInput[], { projectId, opened, supplement, parallel }: RunKind): CaseApprovals => ({
  runId: ev.id, deciderUserId: uid, decidingRoleId: pl.decidingRoleId ?? null, since: d, projectId, opened, supplement,
  costEur: typeof pl.costEur === "number" ? pl.costEur : null, steps: runSteps(ev.id, steps, pl.stepDueDay, parallel),
  done: false, outcome: null, ...(parallel ? { parallel: true, yesEventId: ev.id, returned: null } : {}),
});

const ANSWERS: readonly unknown[] = ["yes", "conditions", "back", "no"];

/**
 * One answer of the current step. An answer for another run, another step or an older revision of the step (a form opened before
 * a send-back) is ignored; the server refuses it before it is written.
 */
const approval: Handler = (ctx, entry) => {
  const { ev, pl, d, target, uid } = entry;
  const c = ctx.cases[target];
  const run = c?.approvals ?? null;
  const answer = pl.approvalAnswer;
  if (!c || run === null || !answer || !ANSWERS.includes(answer)) return;
  const step = answeredStep(run, pl);
  // A parallel run has no send-back.
  if (step === null || (run.parallel === true && answer === "back")) return;
  const conditions = (pl.conditions ?? "").trim();
  step.answers.push({
    answer, reason: pl.reason ?? "", conditions: conditions === "" ? null : conditions,
    present: Number.isInteger(pl.present) ? (pl.present as number) : null, day: d, by: ev.actor, byUserId: uid,
  });
  if (answer === "back") {
    step.dueRev += 1;
    if (typeof pl.nextStepDueDay === "number") step.dueDay = pl.nextStepDueDay;
  } else {
    step.state = answer;
    if (answer === "no") refused(ctx, c, run, step, entry);
    else agreed(ctx, c, run, step, entry);
  }
  c.history.push(ev);
};

/** The step an answer counts for: any step still waiting of a parallel run, only the current one of an old run. */
function answeredStep(run: CaseApprovals, pl: Entry["pl"]): ApprovalStep | null {
  if (run.done || pl.runId !== run.runId) return null;
  const step = run.parallel === true ? run.steps.find((st) => st.id === pl.stepId && st.state === "pending") ?? null : currentOf(run);
  return step !== null && step.id === pl.stepId && step.dueRev === (pl.dueRev ?? 0) ? step : null;
}

const projectOf = (ctx: ReduceCtx, run: CaseApprovals) => (run.projectId === null ? undefined : ctx.book.byId[run.projectId]);

function refused(ctx: ReduceCtx, c: ReducedCase, run: CaseApprovals, step: ApprovalStep, { ev, pl, d, uid }: Entry) {
  if (run.parallel === true) {
    // One no returns the idea to its raiser with the reason: the run ends, nothing was opened, nobody overrules it. The case stays off
    // the desk until the raiser sends it again (case.provisional resend) or withdraws it.
    run.returned = { reason: (pl.reason ?? "").trim(), by: ev.actor, byUserId: uid, day: d, stepId: step.id };
    finishRun(c, run, "no");
  } else if (run.supplement) {
    // A refused supplement ends its run; the decision and the draft stay, and Start stays held by what is still missing.
    finishRun(c, run, "no");
    const project = projectOf(ctx, run);
    if (project) setWaitingForApproval(project, false);
  }
}

function agreed(ctx: ReduceCtx, c: ReducedCase, run: CaseApprovals, step: ApprovalStep, { ev, pl, d }: Entry) {
  const project = projectOf(ctx, run);
  const conditions = (pl.conditions ?? "").trim();
  if (step.state === "conditions" && conditions !== "" && run.opened && project) {
    addCondition(project, `Conditions (${approverOf(ctx, step, ev.actor)}): ${conditions}`);
  }
  // A parallel run waits for the last yes; the settle operation's case.decided then opens the draft (openFromYes).
  const next = run.parallel === true ? undefined : run.steps[run.steps.indexOf(step) + 1];
  if (next) next.dueDay = typeof pl.nextStepDueDay === "number" ? pl.nextStepDueDay : null;
  else if (run.supplement) {
    // The last yes of a supplement adds coverage and ends the run; no case.decided follows.
    finishRun(c, run, "yes");
    if (project) approvalGiven(project, d);
  }
}

const reviewed: Handler = (ctx, { ev, pl, d, target }) => {
  // The review seat sends the raise on to its desk, or the clock does when nobody did. The route and the seat move
  // as a hand-over moves them, but this is no pass and no hand-over, and the answer date does not move.
  const c = ctx.cases[target];
  if (!c || c.review === null || c.review.state !== "pending" || pl.outcome !== "forward") return;
  if (!(c.status === "open" || c.status === "asked")) return;
  if (c.read === null) c.read = d;
  const toSeat = pl.toRoleHolderId ?? null;
  const seat = toSeat === null ? null : ctx.seats.find((s) => s.id === toSeat) ?? null;
  if (typeof pl.routeId === "string" && routeOf(ctx, pl.routeId) !== null) c.routeId = pl.routeId;
  c.assignee = pl.to ?? seat?.label ?? c.assignee;
  c.assigneeSeatId = toSeat;
  c.assigneeRoleId = roleOfSeat(ctx, toSeat);
  c.review = { ...c.review, state: "forwarded", auto: Boolean(pl.auto) };
  c.history.push(ev);
};

const costed: Handler = (ctx, { ev, pl, d, target, uid }) => {
  // The cost estimate, the latest one counts. Who may write it is the server's call; a case that is gone takes none.
  const c = ctx.cases[target];
  if (!c || c.withdrawn !== null || c.merged !== null) return;
  if (!Number.isInteger(pl.eur) || (pl.eur as number) < 0 || (pl.eur as number) > COST_EUR_MAX) return;
  c.cost = { eur: pl.eur as number, basis: (pl.basis ?? "").trim().slice(0, COST_BASIS_MAX), day: d, by: ev.actor, byUserId: uid };
  c.history.push(ev);
};

const clockDue: Handler = (ctx, { ev, pl, target }) => {
  // A fact the scheduler stored. It stays in the case's history; deriveCase (derive.ts) reads it for the escalation.
  const c = ctx.cases[target];
  if (c) {
    c.history.push(ev);
    // An approval fact counts only for the current step at its current revision: a late hand-over names the seat that answers it now,
    // a council that did not meet moves the step to its next meeting.
    const run = c.approvals;
    const step = run === null ? null : currentOf(run);
    if (run !== null && step !== null && pl.originEventId === run.runId && pl.stepId === `${step.id}@${step.dueRev}`) {
      if (pl.kind === "approval" && pl.check === 2 && typeof pl.toRoleHolderId === "string") step.seatId = pl.toRoleHolderId;
      else if (pl.kind === "council" && typeof pl.dueDay === "number") step.dueDay = pl.dueDay;
    }
    // A step before the desk's yes that waited STEP_REMIND_DAYS: the clock reminded its person (30 Nov 2026).
    const st = pl.kind === "step" ? c.steps.find((s) => s.id === pl.stepId) : undefined;
    if (st && st.answer === null && st.removed === null && typeof pl.dueDay === "number") st.reminded.push(pl.dueDay);
  }
};

export const APPROVAL_HANDLERS: [string, Handler][] = [
  ["case.provisional", provisional],
  ["case.approval", approval],
  ["case.reviewed", reviewed],
  ["case.costed", costed],
  ["clock.due", clockDue],
];
