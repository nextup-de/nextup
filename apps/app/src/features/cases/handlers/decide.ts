// The desk's answer and what can follow it: case.decided, case.reopened, case.appealed, case.appeal.decided, case.withdrawn.
import { byClock } from "@/features/clock/actor";
import { returnedRun } from "@/features/approvals/steps";
import type { CaseApprovals } from "@/features/approvals/types";
import { addCondition } from "@/features/projects/conditions";
import { approvalGiven, openOrJoin, setWaitingForApproval } from "@/features/projects/reduce";
import type { ReducedProject } from "@/features/projects/types";
import { noCategoryOf } from "../no";
import type { Decision, ReducedCase } from "../reducer";
import { yesBlockedBy } from "../steps";
import { approverOf, finishRun, openFromYes, stepDone } from "./approval-runs";
import { endReview, reopen, unpause, type Ev, type Handler, type ReduceCtx } from "./context";

type Source = Parameters<typeof openOrJoin>[2];

/**
 * Does this decision count? A case waiting for approval is decided only by the settle operation, once, from its run; nobody else's decision
 * counts, and the settle operation decides nothing else. A supplement run decides nothing: its last yes ends the run in case.approval.
 * `run`: the run it settles, null for a person's own decision; `refused`: it changes nothing.
 */
function settledRun(c: ReducedCase, bySettle: boolean, yes: boolean): { refused: boolean; run: CaseApprovals | null } {
  const waiting = c.status === "approval";
  const run = waiting && bySettle && c.approvals !== null && !c.approvals.supplement ? c.approvals : null;
  if (run !== null) return { refused: yes && !run.steps.every(stepDone), run };
  // The desk's yes comes last: not while a step of this round is open or an approval said no (30 Nov 2026).
  const blocked = yes && c.decided === null && yesBlockedBy(c) !== null;
  return { refused: waiting || bySettle || blocked, run };
}

/** The project a run's final yes opens or decides onto: a parallel run's draft opens now, any other run's is open already, a join links it now. */
function projectOfRun(ctx: ReduceCtx, c: ReducedCase, run: CaseApprovals, { ev, pl }: Ev, source: Source): ReducedProject | null {
  if (run.parallel === true) return openFromYes(ctx, c, run, ev, source);
  if (run.opened) return ctx.book.byId[run.projectId ?? ""] ?? null;
  return openOrJoin(ctx.book, { ...ev, payload: { ...pl, projectId: run.projectId ?? undefined } }, source);
}

/** The project a yes opens or joins; null when it opens none. */
function projectOfYes(ctx: ReduceCtx, c: ReducedCase, run: CaseApprovals | null, x: Ev): ReducedProject | null {
  const { book } = ctx;
  const source: Source = { id: c.id, from: c.from, fromUserId: c.fromUserId, routeId: c.routeId, title: c.title };
  if (run !== null) return projectOfRun(ctx, c, run, x, source);
  // Only the first yes opens a project: a decision cannot fork an idea into two projects. After a reopen the case may
  // open a new one, unless an earlier decision's project is still open (not stopped).
  const stillOpen = c.decisions.some((y) => y.projectId != null && book.byId[y.projectId] !== undefined && !book.byId[y.projectId].stopped);
  return c.decided === null && !stillOpen ? openOrJoin(book, x.ev, source) : null;
}

function decisionFrom({ ev, pl, d, uid }: Ev, answer: Decision["answer"], project: ReducedProject | null, before: Decision | null): Decision {
  // A decision of this cycle keeps what an earlier decision of the same cycle had; a new cycle starts from nothing.
  const { projectId = null, lead = null } = project ? { projectId: project.id, lead: project.lead } : before ?? {};
  return {
    answer, reason: pl.reason ?? "", note: pl.note ?? "", by: ev.actor, byUserId: uid, day: d, projectId, lead,
    category: noCategoryOf({ answer, reason: pl.reason ?? "", category: pl.category }), changeIf: (pl.changeIf ?? "").trim(),
    revisitDay: Number.isInteger(pl.revisitDay) ? (pl.revisitDay as number) : null,
    duplicateOf: typeof pl.duplicateOf === "string" && pl.duplicateOf !== "" ? pl.duplicateOf : null,
    ...(answer === "no" && pl.thank === true ? { thanked: true } : {}),
  };
}

/** A join takes the conditions its approvers named into the brief of the project it joined, now that the case is linked to it. */
function addRunConditions(ctx: ReduceCtx, run: CaseApprovals, project: ReducedProject): void {
  for (const st of run.steps) {
    const said = st.answers.at(-1);
    if (st.state === "conditions" && said?.conditions) addCondition(project, `Conditions (${approverOf(ctx, st, said.by)}): ${said.conditions}`);
  }
}

/** The run is over with this decision, and the project it was about hears it. */
function settleRun(ctx: ReduceCtx, c: ReducedCase, run: CaseApprovals, answer: Decision["answer"], day: number): void {
  const project = run.projectId === null ? undefined : ctx.book.byId[run.projectId];
  if (answer === "yes") c.openingRunId = run.runId;
  if (project && answer === "no" && run.opened) setWaitingForApproval(project, false);
  if (project && answer === "yes") {
    if (run.opened) approvalGiven(project, day);
    else addRunConditions(ctx, run, project);
  }
  finishRun(c, run, answer);
}

const decided: Handler = (ctx, x) => {
  const { ev, pl, d, target, uid } = x;
  const c = ctx.cases[target];
  if (!c || c.status === "merged") return; // a merged case is closed
  const answer = pl.answer === "no" ? "no" : "yes";
  const { refused, run } = settledRun(c, uid === null && ev.actor.startsWith("system:approvals"), answer === "yes");
  if (refused) return;
  if (c.read === null) c.read = d;
  unpause(c, d);
  const project = answer === "yes" ? projectOfYes(ctx, c, run, x) : null;
  const decision = decisionFrom(x, answer, project, c.decided);
  c.notNowInRow = decision.category === "not-now" ? c.notNowInRow + 1 : 0;
  endReview(c);
  c.decisions.push(decision);
  c.decided = decision;
  c.status = "decided";
  c.history.push(ev);
  c.decidedSeq = c.history.length - 1;
  if (run !== null) settleRun(ctx, c, run, answer, d);
};

const reopened: Handler = (ctx, { ev, pl, target, uid }) => {
  // The case is open on a desk again: a no came back on its revisit day (only the clock says so), or a stopped project's idea went back (a person).
  const c = ctx.cases[target];
  if (!c || c.status !== "decided" || c.decided === null) return;
  if (pl.why === "revisit") {
    if (!byClock(ev) || c.decided.answer !== "no") return;
  } else if (pl.why === "stopped") {
    if (byClock(ev)) return;
  } else if (pl.why === "resent") {
    // The raiser sends a rejected idea again (30 Nov 2026): back to the desk that judged it, for a new round of steps.
    if (byClock(ev) || c.decided.answer !== "no" || uid === null || uid !== c.fromUserId) return;
  } else return;
  c.history.push(ev);
  reopen(ctx, c, ev, pl.why, pl.why === "resent" ? pl.toRoleHolderId ?? c.assigneeSeatId : pl.toRoleHolderId ?? null, pl.dueDay);
};

const appealed: Handler = (ctx, { ev, pl, d, target, uid }) => {
  // The raiser's second look: once per case, at a no.
  const c = ctx.cases[target];
  if (!c || c.status !== "decided" || c.decided?.answer !== "no" || c.appeal !== null) return;
  c.appeal = { text: (pl.text ?? "").trim(), day: d, by: ev.actor, byUserId: uid, seatId: pl.toRoleHolderId ?? null, decided: null };
  c.history.push(ev);
};

const appealDecided: Handler = (ctx, { ev, pl, d, target, uid }) => {
  const c = ctx.cases[target];
  if (!c || c.status !== "decided" || c.appeal === null || c.appeal.decided !== null || typeof pl.uphold !== "boolean") return;
  c.appeal.decided = { uphold: pl.uphold, reason: (pl.reason ?? "").trim(), by: ev.actor, byUserId: uid, day: d };
  c.history.push(ev);
  // Not upheld: the case is open again on the route owner's desk, with a new answer date.
  if (!pl.uphold) reopen(ctx, c, ev, "appeal", null, undefined);
};

const withdrawn: Handler = (ctx, { ev, pl, d, target, uid }) => {
  // Only the raiser, only before a decision (features/cases/permissions.ts); the clock stops with it.
  const c = ctx.cases[target];
  if (!c || c.fromUserId === null || uid !== c.fromUserId || c.decided || c.withdrawn) return;
  // A returned idea is the raiser's again: they may send it again or take it back.
  if (c.status !== "open" && c.status !== "discussion" && c.status !== "asked" && returnedRun(c) === null) return;
  unpause(c, d);
  c.withdrawn = { day: d, by: ev.actor, byUserId: uid, note: (pl.note ?? "").trim().slice(0, 500) };
  endReview(c);
  c.status = "withdrawn";
  c.history.push(ev);
};

export const DECIDE_HANDLERS: [string, Handler][] = [
  ["case.decided", decided],
  ["case.reopened", reopened],
  ["case.appealed", appealed],
  ["case.appeal.decided", appealDecided],
  ["case.withdrawn", withdrawn],
];
