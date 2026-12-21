// The desk's answer and what can follow it: case.decided, case.reopened, case.appealed, case.appeal.decided, case.withdrawn.
import { byClock } from "@/features/clock/actor";
import { returnedRun } from "@/features/approvals/steps";
import { addCondition, approvalGiven, openOrJoin, setWaitingForApproval } from "@/features/projects/reduce";
import { noCategoryOf } from "../no";
import type { Decision } from "../reducer";
import { yesBlockedBy } from "../steps";
import { approverOf, finishRun, openFromYes, stepDone } from "./approval-runs";
import { endReview, reopen, unpause, type Handler } from "./context";

const decided: Handler = (ctx, { ev, pl, d, target, uid }) => {
  const { book } = ctx;
  const c = ctx.cases[target];
  if (!c || c.status === "merged") return; // a merged case is closed (plan SEE)
  // A case waiting for approval is decided only by the settle operation, once, from its run (plan GAT, D21, D32); nobody else's decision counts,
  // and the settle operation decides nothing else. A supplement run decides nothing (D33): its last yes ends the run in case.approval.
  const run = c.approvals;
  const bySettle = uid === null && ev.actor.startsWith("system:approvals");
  const settling = c.status === "approval" && run !== null && !run.supplement && bySettle;
  if ((c.status === "approval" || bySettle) && !settling) return;
  if (settling && run !== null && pl.answer !== "no" && !run.steps.every(stepDone)) return;
  // The desk's yes comes last: not while a step of this round is open or an approval said no (30 Nov 2026).
  if (!settling && pl.answer !== "no" && c.decided === null && yesBlockedBy(c) !== null) return;
  if (c.read === null) c.read = d;
  unpause(c, d);
  const answer = pl.answer === "no" ? "no" : "yes";
  // Only the first yes opens a project: a decision cannot fork an idea into two projects. After a reopen the case may
  // open a new one, unless an earlier decision's project is still open (not stopped).
  const stillOpen = c.decisions.some((x) => x.projectId != null && book.byId[x.projectId] !== undefined && !book.byId[x.projectId].stopped);
  const first = settling || (c.decided === null && !stillOpen);
  const source = { id: c.id, from: c.from, fromUserId: c.fromUserId, routeId: c.routeId, title: c.title };
  // The run's draft is already open: the yes decides onto it, no second project. A join links the case to the project now (D21).
  const project = !first || answer !== "yes" ? null
    : settling && run !== null ? (run.parallel === true ? openFromYes(ctx, c, run, ev, source) : run.opened ? book.byId[run.projectId ?? ""] ?? null : openOrJoin(book, { ...ev, payload: { ...pl, projectId: run.projectId ?? undefined } }, source))
    : openOrJoin(book, ev, source);
  const category = noCategoryOf({ answer, reason: pl.reason ?? "", category: pl.category });
  const decision: Decision = {
    answer, reason: pl.reason ?? "", note: pl.note ?? "", by: ev.actor, byUserId: uid, day: d,
    // A decision of this cycle keeps what an earlier decision of the same cycle had; a new cycle starts from nothing.
    projectId: project ? project.id : c.decided?.projectId ?? null, lead: project ? project.lead : c.decided?.lead ?? null,
    category, changeIf: (pl.changeIf ?? "").trim(), revisitDay: Number.isInteger(pl.revisitDay) ? (pl.revisitDay as number) : null,
    duplicateOf: typeof pl.duplicateOf === "string" && pl.duplicateOf !== "" ? pl.duplicateOf : null,
    ...(answer === "no" && pl.thank === true ? { thanked: true } : {}),
  };
  c.notNowInRow = category === "not-now" ? c.notNowInRow + 1 : 0;
  endReview(c);
  c.decisions.push(decision);
  c.decided = decision;
  c.status = "decided";
  c.history.push(ev);
  c.decidedSeq = c.history.length - 1;
  if (settling && run !== null) {
    const onProject = run.projectId === null ? undefined : book.byId[run.projectId];
    if (answer === "yes") {
      c.openingRunId = run.runId;
      if (onProject) {
        if (run.opened) approvalGiven(onProject, d);
        // A join takes the conditions its approvers named into the brief of the project it joined, now that the case is linked to it (D22).
        else run.steps.forEach((st) => { const said = st.answers.at(-1); if (st.state === "conditions" && said?.conditions) addCondition(onProject, `Conditions (${approverOf(ctx, st, said.by)}): ${said.conditions}`); });
      }
    } else if (onProject && run.opened) setWaitingForApproval(onProject, false);
    finishRun(c, run, answer);
  }
};

const reopened: Handler = (ctx, { ev, pl, target, uid }) => {
  // The case is open on a desk again (D12): a no came back on its revisit day (only the clock says so), or a stopped project's idea went back (a person).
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
  // The raiser's second look: once per case, at a no (D18).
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
  // A returned idea (decision B) is the raiser's again: they may send it again or take it back.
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
