// A case of My cases with its whole life: past the decision it follows the project the yes opened.
import { returnedRun } from "@/features/approvals/steps";
import { LOOP_DEFAULTS } from "@/features/loop/rules";
import { projectLabel } from "@/features/projects/selectors";
import type { ReducedProject } from "@/features/projects/types";
import { translate, type MessageKey } from "@/i18n";
import { expectedByDay } from "../raiser-view";
import type { Decision, ReducedCase } from "../reducer";
import type { DayFmt } from "../rows";
import { answeredClock, decidedReply, deskReply, deskReplyBy, waitingClock } from "./answers";
import { lifeSteps, measuredLabel, projectStatus } from "./life-steps";
import type { LT, MineLoop, MineRow, MineStatus } from "./row";

const PROJECT_STATUS_LOWER: Record<ReducedProject["status"], MessageKey> = {
  planning: "cases.statusLowerPlanning", running: "cases.statusLowerInProgress", measuring: "cases.statusLowerDone",
  measured: "cases.statusLowerMeasured", recognised: "cases.statusLowerRecognised", stopped: "cases.statusLowerStopped",
};

/** "Decision expected by {date}", or past that day "Decision was expected by {date}". */
function expectedLine(t: LT, c: ReducedCase, day: number, f: DayFmt): string {
  const by = expectedByDay(c) ?? c.dueDay;
  return t(day > by ? "caseSee.decisionExpectedLate" : "caseSee.decisionExpected", { date: f(by) });
}

const OPEN_STATUS: Partial<Record<ReducedCase["status"], MessageKey>> = {
  approval: "approvals.waitsForApproval", // a 'Yes, if approved' waits for its approvals
  discussion: "cases.statusInDiscussion",
  asked: "cases.statusQuestionForYou",
};

function lifeStatus(t: LT, c: ReducedCase, p: ReducedProject | null): MineStatus {
  const dec = c.decided;
  if (p && dec?.answer === "yes") return projectStatus(p.status, t.locale);
  if (dec) return t(dec.answer === "yes" ? "cases.statusApproved" : "cases.statusDeclined") as MineStatus;
  return t(OPEN_STATUS[c.status] ?? "cases.statusSent") as MineStatus;
}

/** How far the project is: its steps while it runs, its result once measured. */
function projectProgress(t: LT, p: ReducedProject): string {
  if (p.status === "running" && p.steps.length) {
    return t("cases.progressSteps", { done: p.steps.filter((s) => s.column === "done").length, total: p.steps.length });
  }
  if (p.status === "measured" || p.status === "recognised") return ": " + measuredLabel(p, t.locale) + ".";
  return t("cases.progressNone");
}

function projectClock(t: LT, p: ReducedProject, dec: Decision, f: DayFmt): string {
  const named = projectLabel(p) + " " + p.title;
  if (p.stopped) return t("cases.clockStopped", { named, date: f(p.stopped.day), why: p.stopped.why });
  const status = translate(t.locale, PROJECT_STATUS_LOWER[p.status]);
  return t("cases.clockProject", { date: f(dec.day), by: dec.by, named, status, progress: projectProgress(t, p), lead: p.lead });
}

function lifeClock(t: LT, c: ReducedCase, day: number, f: DayFmt, promiseDays: number, loop: MineLoop): string {
  const dec = c.decided, talk = c.discussion;
  if (dec) return loop.project ? projectClock(t, loop.project, dec, f) : answeredClock(t, c, dec);
  if (c.status === "approval") return returnedRun(c) !== null ? t("approvals.backWithYou") : t("approvals.waitsForApproval"); // one no returned it
  if (!talk) return waitingClock(t, c, f, promiseDays);
  if (talk.ready) return t("cases.clockTalkReady", { who: c.assignee });
  // The raiser reads the day the decision is expected, not the next check-in.
  const round = t("cases.roundOf", { round: Math.max(1, talk.round), max: loop.rules.discussMaxRounds });
  return `${t("cases.statusInDiscussion")} · ${round} · ${expectedLine(t, c, day, f)}.`;
}

/** The last thing said to the raiser: the decision, the last check-in, what the discussion still misses, else what the desk said. */
function lifeReply(t: LT, c: ReducedCase, day: number, f: DayFmt, loop: MineLoop): string {
  const dec = c.decided, talk = c.discussion;
  if (dec) return decidedReply(t, c, dec, f, day, loop.rules.appealDays ?? LOOP_DEFAULTS.appealDays);
  const last = talk?.rounds[talk.rounds.length - 1];
  if (last) return last.note || (last.next === "decide" ? t("cases.replyReady") : t("cases.replyAnotherRound"));
  if (talk) return talk.missing ? t("cases.replyMissing", { text: talk.missing }) : t("cases.replyAsked", { count: talk.invited.length });
  return deskReply(t, c, f) ?? t("cases.replyNoneOn", { who: c.assignee });
}

function lifeReplyBy(t: LT, c: ReducedCase, f: DayFmt, promiseDays: number): string {
  const dec = c.decided, talk = c.discussion;
  if (dec) return dec.by + " · " + f(dec.day);
  const last = talk?.rounds[talk.rounds.length - 1];
  if (last) return t("cases.replyByCheckin", { by: last.by, round: last.round, date: f(last.day) });
  if (!talk) return deskReplyBy(t, c, f, promiseDays);
  return talk.by + " · " + f(talk.startedDay) + (talk.invited.length ? t("cases.replyByWith", { names: talk.invited.join(", ") }) : "");
}

export function lifeRow(c: ReducedCase, day: number, f: DayFmt, promiseDays: number, loop: MineLoop, t: LT): MineRow {
  const p = loop.project;
  const measured = p && p.measures.length ? measuredLabel(p, t.locale) : null;
  return {
    id: c.id, kind: "case", sortDay: c.raisedDay, title: c.title, status: lifeStatus(t, c, p), overdue: c.overdue || !!p?.overdue,
    canReply: c.status === "asked", replyTo: c.question ? c.question.by : "",
    submitted: t("cases.submitted", { date: f(c.raisedDay), from: c.from }),
    clock: lifeClock(t, c, day, f, promiseDays, loop), steps: lifeSteps(c, f, loop, t.locale),
    reply: lifeReply(t, c, day, f, loop), replyBy: lifeReplyBy(t, c, f, promiseDays),
    outcome: measured ?? t("cases.whenPending"), outcomeNote: measured ? t("cases.outcomeAgainstBaseline") : t("cases.outcomeAfterProject"),
    project: p ? { id: p.id, label: projectLabel(p), title: p.title } : null,
  };
}
