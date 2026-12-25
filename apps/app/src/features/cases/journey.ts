// The journey of one case: where it has been and where it is, as plain ids and day numbers. The words are built where it is drawn
// (features/cases/mine/journey-steps.ts).
import type { SeatRow } from "@/features/auth/identity";
import { currentStep, runsOf } from "@/features/approvals/steps";
import type { CaseApprovals } from "@/features/approvals/types";
import type { ReducedProject } from "@/features/projects/types";
import { noCategoryOf, type AnyNoCategory } from "./no";
import { expectedByDay } from "./raiser-view";
import type { ReducedCase } from "./reducer";

type JourneyStageId = "raised" | "review" | "desk" | "discussion" | "decision" | "approval" | "project";
type JourneyState = "done" | "now" | "late" | "todo" | "skipped";
/** What a stage came to, when it came to something; the words are built where the journey is drawn. */
type JourneyOutcome =
  | { kind: "yes" }
  | { kind: "no"; category: AnyNoCategory }
  | { kind: "withdrawn" }
  | { kind: "merged"; into: string }
  | { kind: "cameBack"; day: number }
  // Review and approvals: the review forwarded the idea (the clock when `auto`), sent it back to its author or ended with the case;
  // the yes waits for approval; an approval run ended with its final yes or with a no.
  | { kind: "forwarded"; auto: boolean }
  | { kind: "sentBack" }
  | { kind: "reviewEnded" }
  | { kind: "provisional" }
  | { kind: "approved" }
  | { kind: "refused" }
  | { kind: "project"; status: "settingUp" | "started" | "done" | "measured" | "recognised" | "stopped" };
/** `roleId`: the role that holds the stage (null for raised and project); `day`: when it was done; `dueDay`: by when it is due. */
export type JourneyStage = {
  id: JourneyStageId; state: JourneyState; roleId: string | null; day: number | null; dueDay: number | null; outcome: JourneyOutcome | null;
  /** An approval stage: the run it shows (several runs of one case are several stages, oldest first), and whether it asked only what a
   *  decided case lacked. */
  runId?: string; supplement?: boolean;
};
/** `seats` and `councils` name the role of the review seat and of a council step's secretary; without them those stages have no role. */
export type JourneyOpts = {
  discussion: boolean; projects: boolean; today: number;
  seats?: readonly Pick<SeatRow, "id" | "roleId">[]; councils?: readonly { id: string; secretaryRoleId: string }[];
};

const PROJECT_OUTCOME: Record<ReducedProject["status"], Extract<JourneyOutcome, { kind: "project" }>["status"]> = {
  planning: "settingUp", running: "started", measuring: "done", measured: "measured", recognised: "recognised", stopped: "stopped",
};

/** A stage with nothing to say yet: no role, no day, no outcome. */
const bare = (id: JourneyStageId, state: JourneyState): JourneyStage => ({ id, state, roleId: null, day: null, dueDay: null, outcome: null });

/**
 * The review stage: only for a case that had a review. Pending it is now, or late past the days it was given; forwarded it is done, with
 * the day the forward was written.
 */
function reviewStage(c: ReducedCase, opts: JourneyOpts): JourneyStage | null {
  const r = c.review;
  if (r === null) return null;
  const roleId = opts.seats?.find((s) => s.id === r.seatId)?.roleId ?? null;
  if (r.state === "forwarded") {
    const day = c.history.findLast((e) => e.type === "case.reviewed")?.day ?? null;
    return { ...bare("review", "done"), roleId, day, outcome: { kind: "forwarded", auto: r.auto } };
  }
  if (r.state === "ended") return { ...bare("review", "done"), roleId, outcome: { kind: "reviewEnded" } };
  const late = opts.today > r.dueDay && r.waitsOn === null;
  return { ...bare("review", late ? "late" : "now"), roleId, dueDay: r.dueDay, outcome: r.waitsOn === "raiser" ? { kind: "sentBack" } : null };
}

const stepRole = (step: NonNullable<ReturnType<typeof currentStep>>, opts: JourneyOpts): string | null =>
  step.kind === "council" ? opts.councils?.find((k) => k.id === step.councilId)?.secretaryRoleId ?? null : step.roleId ?? null;

/** One approval run as a stage: waiting on its current step, or done with the final yes or the no, with the day of its last answer. */
function approvalStage(run: CaseApprovals, opts: JourneyOpts): JourneyStage {
  const base = { id: "approval" as const, runId: run.runId, supplement: run.supplement };
  const step = currentStep(run);
  if (!run.done && step !== null) {
    const late = step.dueDay !== null && opts.today > step.dueDay;
    return { ...base, state: late ? "late" : "now", roleId: stepRole(step, opts), day: null, dueDay: step.dueDay, outcome: null };
  }
  const answered = run.steps.flatMap((s) => s.answers.map((a) => ({ step: s, day: a.day })));
  const last = answered[answered.length - 1];
  const outcome: JourneyOutcome = { kind: run.outcome === "yes" ? "approved" : "refused" };
  return { ...base, state: "done", roleId: last ? stepRole(last.step, opts) : null, day: last?.day ?? run.since, dueDay: null, outcome };
}

/** Where a case stands, as the stages after the review ask it. */
type Standing = {
  /** Decided, withdrawn or merged. */
  ended: boolean;
  /** The discussion that is going on now; null when there is none, also after it ended. */
  openTalk: ReducedCase["discussion"];
  /** The first yes waits for its approvals: the case is off the desk. */
  approving: CaseApprovals | null;
  /** The role whose desk has the case. */
  roleId: string | null;
  /** The day a running discussion is expected to end. */
  expected: number | null;
};

function standingOf(c: ReducedCase): Standing {
  const run = c.approvals;
  return {
    ended: c.decided !== null || c.withdrawn !== null || c.merged !== null,
    openTalk: c.status === "discussion" ? c.discussion : null,
    approving: run !== null && !run.done && !run.supplement && c.decided === null ? run : null,
    roleId: c.escalated?.toRoleId ?? c.assigneeRoleId,
    expected: expectedByDay(c),
  };
}

/** The desk: it holds the case until the discussion starts or the case ends. While the review holds the raise the desk has not got it yet. */
function deskStage(c: ReducedCase, at: Standing): JourneyStage {
  const inReview = c.review?.state === "pending";
  const done = at.ended || at.openTalk !== null || at.approving !== null;
  const back = at.ended ? undefined : c.reopens[c.reopens.length - 1];
  const state = (): JourneyState => {
    if (inReview && !at.ended) return "todo";
    if (done) return c.withdrawn !== null && c.read === null ? "skipped" : "done"; // taken back before the desk read it
    return c.overdue ? "late" : "now";
  };
  return {
    id: "desk", state: state(), roleId: inReview ? null : at.roleId, day: c.read, dueDay: done || inReview ? null : c.dueDay,
    outcome: back ? { kind: "cameBack", day: back.day } : null,
  };
}

/** The discussion: skipped when the case ended without one. */
function discussionStage(c: ReducedCase, at: Standing, today: number): JourneyStage {
  if (c.discussion === null) return bare("discussion", at.ended ? "skipped" : "todo");
  const stage = { ...bare("discussion", "done"), roleId: at.roleId, day: c.discussion.startedDay };
  if (at.openTalk === null || at.openTalk.ready) return stage;
  return { ...stage, state: at.expected !== null && today > at.expected ? "late" : "now", dueDay: at.expected };
}

/** The decision: open while the case is on a desk (its answer date, or in a discussion the day it is expected to end), done with its outcome. */
function decisionStage(c: ReducedCase, at: Standing): JourneyStage {
  const done = (day: number, outcome: JourneyOutcome): JourneyStage => ({ ...bare("decision", "done"), day, outcome });
  const dec = c.decided;
  if (dec !== null) return done(dec.day, dec.answer === "yes" ? { kind: "yes" } : { kind: "no", category: noCategoryOf(dec) ?? "other" });
  if (c.withdrawn !== null) return done(c.withdrawn.day, { kind: "withdrawn" });
  if (c.merged !== null) return done(c.merged.day, { kind: "merged", into: c.merged.into });
  // The desk said 'Yes, if approved': that is its answer; the decision is final when the approval run ends.
  if (at.approving) return done(at.approving.since, { kind: "provisional" });
  // Only a discussion that is ready leaves the decision itself as the open step.
  const open = bare("decision", "todo");
  const dueDay = at.expected ?? c.dueDay;
  return at.openTalk?.ready ? { ...open, state: "now", roleId: at.roleId, dueDay } : { ...open, dueDay };
}

/** The project: skipped after a no, a withdrawal or a merge. A draft that opened with 'Yes, if approved' begins once the approvals are in. */
function projectStage(c: ReducedCase, project: ReducedProject | null | undefined): JourneyStage {
  if (c.withdrawn !== null || c.merged !== null || c.decided?.answer === "no") return bare("project", "skipped");
  if (!project || (project.waitsForApproval && c.decided === null)) return bare("project", "todo");
  const outcome: JourneyOutcome = { kind: "project", status: PROJECT_OUTCOME[project.status] };
  if (project.stopped !== null) return { ...bare("project", "done"), day: project.stopped.day, outcome };
  if (project.status === "recognised") return { ...bare("project", "done"), day: project.reward?.day ?? null, outcome };
  return { ...bare("project", project.overdue ? "late" : "now"), dueDay: project.dueDay, outcome };
}

/**
 * The stages of one case, in order: raised, review, desk, discussion, decision, approvals, project. A stage the company switched off is not
 * in the list; a discussion that never happened is skipped once the case ended without one, and so is the project after a no, a withdrawal
 * or a merge. A case that came back (a revisit, a second look that was not upheld) has its desk stage now again, with the day it came back,
 * and its decision open. The approvals are one stage per run, oldest first, every finished run and the active one: a run the case's reopen
 * ended stays before the run that follows it, and a supplement run is a later approval in the same place.
 */
export function journeyOf(c: ReducedCase, project: ReducedProject | null | undefined, opts: JourneyOpts): JourneyStage[] {
  const at = standingOf(c);
  const review = reviewStage(c, opts);
  const runs = [...runsOf(c)].reverse();
  return [
    { ...bare("raised", "done"), day: c.raisedDay },
    ...(review ? [review] : []),
    deskStage(c, at),
    ...(opts.discussion ? [discussionStage(c, at, opts.today)] : []),
    decisionStage(c, at),
    ...runs.map(({ run }) => approvalStage(run, opts)),
    ...(opts.projects ? [projectStage(c, project)] : []),
  ];
}
