// Review, cost and approval runs (plan GAT): case.provisional, case.approval, case.reviewed, case.costed, and the clock's clock.due facts.
import { COST_BASIS_MAX, COST_EUR_MAX } from "@/features/approvals/types";
import { returnedRun } from "@/features/approvals/steps";
import { addCondition, approvalGiven, openOrJoin, setWaitingForApproval } from "@/features/projects/reduce";
import { approverOf, currentOf, finishRun, runSteps } from "./approval-runs";
import { roleOfSeat, routeOf, type Handler } from "./context";

const provisional: Handler = (ctx, { ev, pl, d, target, uid }) => {
  // A yes that waits for approval starts a run whose id is this event's (plan GAT, D21, D32). The server stamped the steps, their limits, the first
  // due day, the deciding role and the cost into the event; nothing is read from the configuration here.
  const c = ctx.cases[target];
  const steps = Array.isArray(pl.approvals) ? pl.approvals : [];
  const supplement = pl.supplement === true;
  if (pl.resend === true) {
    // The raiser sends a returned idea again (decision B): a fresh parallel run among the approvers the server stamped, on the first decider's yes,
    // which still opens the draft once all of them say yes. The case stays off the desk; its clock stays stopped.
    const last = c ? returnedRun(c) : null;
    if (!c || last === null || steps.length === 0 || c.withdrawn !== null) return;
    c.approvals = {
      runId: ev.id, deciderUserId: last.deciderUserId, decidingRoleId: last.decidingRoleId, since: d, projectId: last.projectId, opened: false, supplement: false,
      costEur: last.costEur, steps: runSteps(ev.id, steps, pl.stepDueDay, true), done: false, outcome: null, parallel: true, yesEventId: last.yesEventId ?? last.runId, returned: null,
    };
    c.history.push(ev);
    return;
  }
  if (!c || c.approvals !== null || c.withdrawn !== null || c.status === "merged" || steps.length === 0) return;
  if (supplement ? c.decided?.answer !== "yes" : c.decided !== null) return;
  // A supplement asks what the decided case still lacks, for the draft it opened (D33). It needs that draft, not started and not stopped.
  const decidedProject = supplement ? ctx.book.byId[c.decided?.projectId ?? ""] : undefined;
  if (supplement && (!decidedProject || decidedProject.stopped !== null || decidedProject.startedDay !== null)) return;
  const named = typeof pl.projectId === "string" && pl.projectId !== "" ? pl.projectId : null;
  const joins = !supplement && named !== null && ctx.book.byId[named] !== undefined;
  const projectId = supplement ? decidedProject?.id ?? null : joins ? named : named ?? `p_${ev.id}`;
  // A parallel run (decisions A to D) opens nothing now: the draft comes with the last yes (openFromYes).
  const parallel = pl.parallel === true && !supplement;
  if (!supplement && !joins && !parallel) {
    // A new draft opens exactly as SET's yes with a draft does; the decider is the actor.
    openOrJoin(ctx.book, { ...ev, payload: { ...pl, projectId: projectId ?? undefined, draft: true } }, { id: c.id, from: c.from, fromUserId: c.fromUserId, routeId: c.routeId, title: c.title });
  }
  const opened = !joins && !parallel;
  const project = projectId === null ? undefined : ctx.book.byId[projectId];
  if (opened && project) setWaitingForApproval(project, true);
  c.approvals = {
    runId: ev.id, deciderUserId: uid, decidingRoleId: pl.decidingRoleId ?? null, since: d, projectId, opened, supplement, costEur: typeof pl.costEur === "number" ? pl.costEur : null,
    steps: runSteps(ev.id, steps, pl.stepDueDay, parallel),
    done: false, outcome: null, ...(parallel ? { parallel: true, yesEventId: ev.id, returned: null } : {}),
  };
  if (!supplement) {
    // The case leaves the desk and its promise clock stops until the run decides it (D21).
    if (c.read === null) c.read = d;
    if (c.pausedSince !== null) c.pausedDays += d - c.pausedSince;
    c.pausedSince = d;
    c.status = "approval";
  }
  c.history.push(ev);
};

const approval: Handler = (ctx, { ev, pl, d, target, uid }) => {
  // One answer of the current step (plan GAT, D22). An answer for another run, another step or an older revision of the step (a form opened before
  // a send-back) is ignored; the server refuses it before it is written.
  const c = ctx.cases[target];
  const run = c?.approvals ?? null;
  if (!c || run === null || run.done || pl.runId !== run.runId) return;
  // A parallel run takes the answer of any step still waiting (decision D); an old run only its current step's. A parallel run has no send-back.
  const step = run.parallel === true ? run.steps.find((st) => st.id === pl.stepId && st.state === "pending") ?? null : currentOf(run);
  const answer = pl.approvalAnswer;
  if (step === null || step.id !== pl.stepId || step.dueRev !== (pl.dueRev ?? 0)) return;
  if (answer !== "yes" && answer !== "conditions" && answer !== "back" && answer !== "no") return;
  if (run.parallel === true && answer === "back") return;
  const conditions = (pl.conditions ?? "").trim();
  step.answers.push({
    answer, reason: pl.reason ?? "", conditions: conditions === "" ? null : conditions, present: Number.isInteger(pl.present) ? (pl.present as number) : null,
    day: d, by: ev.actor, byUserId: uid,
  });
  const index = run.steps.indexOf(step);
  const project = run.projectId === null ? undefined : ctx.book.byId[run.projectId];
  if (answer === "back") {
    step.dueRev += 1;
    if (typeof pl.nextStepDueDay === "number") step.dueDay = pl.nextStepDueDay;
  } else if (answer === "no") {
    step.state = "no";
    if (run.parallel === true) {
      // One no returns the idea to its raiser with the reason (decision B): the run ends, nothing was opened, nobody overrules it. The case stays off
      // the desk until the raiser sends it again (case.provisional resend) or withdraws it.
      run.returned = { reason: (pl.reason ?? "").trim(), by: ev.actor, byUserId: uid, day: d, stepId: step.id };
      finishRun(c, run, "no");
    } else if (run.supplement) {
      // A refused supplement ends its run; the decision and the draft stay, and Start stays held by what is still missing (D33).
      finishRun(c, run, "no");
      if (project) setWaitingForApproval(project, false);
    }
  } else {
    step.state = answer;
    if (answer === "conditions" && conditions !== "" && run.opened && project) addCondition(project, `Conditions (${approverOf(ctx, step, ev.actor)}): ${conditions}`);
    // A parallel run waits for the last yes; the settle operation's case.decided then opens the draft (openFromYes).
    const next = run.parallel === true ? undefined : run.steps[index + 1];
    if (next) next.dueDay = typeof pl.nextStepDueDay === "number" ? pl.nextStepDueDay : null;
    else if (run.supplement) {
      // The last yes of a supplement adds coverage and ends the run; no case.decided follows (D33).
      finishRun(c, run, "yes");
      if (project) approvalGiven(project, d);
    }
  }
  c.history.push(ev);
};

const reviewed: Handler = (ctx, { ev, pl, d, target }) => {
  // The review seat sends the raise on to its desk (plan GAT, D12, D13), or the clock does when nobody did (D14). The route and the seat move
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
  // The cost estimate, the latest one counts (D18). Who may write it is the server's call; a case that is gone takes none.
  const c = ctx.cases[target];
  if (!c || c.withdrawn !== null || c.merged !== null) return;
  if (!Number.isInteger(pl.eur) || (pl.eur as number) < 0 || (pl.eur as number) > COST_EUR_MAX) return;
  c.cost = { eur: pl.eur as number, basis: (pl.basis ?? "").trim().slice(0, COST_BASIS_MAX), day: d, by: ev.actor, byUserId: uid };
  c.history.push(ev);
};

const clockDue: Handler = (ctx, { ev, pl, target }) => {
  // A fact the scheduler stored (CLK/D10). It stays in the case's history; deriveCase (derive.ts) reads it for the escalation.
  const c = ctx.cases[target];
  if (c) {
    c.history.push(ev);
    // An approval fact counts only for the current step at its current revision (plan GAT, D23): a late hand-over names the seat that answers it now,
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
