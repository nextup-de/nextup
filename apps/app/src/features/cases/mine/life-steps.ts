// The life of one case as steps, from sent to recognised, and what its project's status and result read as.
import type { ReducedProject } from "@/features/projects/types";
import { DEFAULT_LOCALE, translate, type Locale, type MessageKey } from "@/i18n";
import type { ReducedCase } from "../reducer";
import type { DayFmt } from "../rows";
import { step, withLocale, type LifeStatus, type LT, type MineLoop, type Step, type StepTone } from "./row";

const PROJECT_STATUS_KEY: Record<ReducedProject["status"], MessageKey> = {
  planning: "cases.statusPlanning", running: "cases.statusInProgress", measuring: "cases.statusDone",
  measured: "cases.statusMeasured", recognised: "cases.statusRecognised", stopped: "cases.statusStopped",
};
/** The project status as a row shows it; English by default, the locale's text when given. */
export const projectStatus = (status: ReducedProject["status"], locale: Locale = DEFAULT_LOCALE): LifeStatus =>
  translate(locale, PROJECT_STATUS_KEY[status]) as LifeStatus;

// "better (42 → 31 min)": the latest measure against the baseline, as the verdict says it.
export function measuredLabel(p: Pick<ReducedProject, "baseline" | "measures" | "verdict">, locale: Locale = DEFAULT_LOCALE): string {
  const m = p.measures[p.measures.length - 1];
  if (!m) return p.verdict ?? translate(locale, "cases.whenNotMeasured");
  const b = p.baseline && !p.baseline.none ? p.baseline : null;
  return m.verdict + (b ? " (" + b.value + " → " + m.value + (b.unit ? " " + b.unit : "") + ")" : "");
}

/** The discussion: over once the case is decided or its last check-in said it is ready, else in its round until the next check-in. */
function discussionStep(t: LT, c: ReducedCase, talk: NonNullable<ReducedCase["discussion"]>, f: DayFmt, loop: MineLoop): Step {
  const last = talk.rounds[talk.rounds.length - 1];
  const label = t("cases.statusInDiscussion");
  if (c.decided) return step(label, t("cases.whenRounds", { count: Math.max(1, talk.rounds.length) }), "done");
  if (talk.ready && last) return step(label, t("cases.whenReady", { date: f(last.day) }), "done");
  const round = { round: Math.max(1, talk.round), max: loop.rules.discussMaxRounds, date: f(c.dueDay) };
  return step(label, t("cases.whenRound", round), c.overdue ? "late" : "now");
}

/** The decision nobody made yet, outside a discussion: with the raiser, past its day or due on it. */
export function openDecisionStep(t: LT, c: ReducedCase, f: DayFmt): Step {
  const label = t("cases.statusDecided");
  if (c.status === "asked") return step(label, t("cases.whenQuestionForYou"), "now");
  if (c.overdue) return step(label, t("cases.whenOverdue"), "late");
  return step(label, t("cases.whenDue", { date: f(c.dueDay) }), c.read !== null ? "now" : "todo");
}

function decisionStep(t: LT, c: ReducedCase, f: DayFmt): Step {
  const dec = c.decided, talk = c.discussion;
  if (dec) return step(t(dec.answer === "yes" ? "cases.statusApproved" : "cases.statusDeclined"), f(dec.day), "done");
  if (!talk || c.status === "asked") return openDecisionStep(t, c, f);
  return step(t("cases.statusDecided"), talk.ready ? t("cases.whenDueNow") : t("cases.whenAfterDiscussion"), talk.ready ? "now" : "todo");
}

/** Planning and the work itself: what happens until the project is done. */
function workSteps(t: LT, p: ReducedProject, f: DayFmt): Step[] {
  const started = p.startedDay !== null;
  const planning = started
    ? step(t("cases.statusPlanning"), f(p.openedDay), "done")
    : step(t("cases.statusPlanning"), t("cases.whenSince", { date: f(p.openedDay) }), nowOrLate(p, "planning"));
  const progress = p.steps.length
    ? t("cases.whenSteps", { done: p.steps.filter((s) => s.column === "done").length, total: p.steps.length })
    : t("cases.whenSince", { date: f(p.startedDay ?? p.openedDay) });
  const tone: StepTone = started ? "now" : "todo";
  return [planning, step(t("cases.statusInProgress"), started ? progress : "—", p.doneDay !== null ? "done" : tone)];
}

const nowOrLate = (p: ReducedProject, status: ReducedProject["status"]): StepTone => (p.status === status && p.overdue ? "late" : "now");

/** Its result: measured against the baseline once it is done. */
function measuredStep(t: LT, p: ReducedProject, f: DayFmt): Step {
  const label = t("cases.statusMeasured");
  const done = p.doneDay !== null;
  if (p.measures.length > 0) return step(label, measuredLabel(p, t.locale), "done");
  return step(label, done && p.dueDay !== null ? t("cases.whenDue", { date: f(p.dueDay) }) : "—", done ? nowOrLate(p, "measuring") : "todo");
}

function recognisedStep(t: LT, p: ReducedProject, f: DayFmt): Step {
  const label = t("cases.statusRecognised");
  if (p.reward) return step(label, f(p.reward.day), "done");
  return p.rewardDue ? step(label, t("cases.whenDueBare"), "now") : step(label, "—", "todo");
}

const doneStep = (t: LT, p: ReducedProject, f: DayFmt): Step =>
  (p.doneDay !== null ? step(t("cases.statusDone"), f(p.doneDay), "done") : step(t("cases.statusDone"), "—", "todo"));

// The life of one case, one step each: Sent · Read · In discussion · Approved · Planning ·
// In progress · Done · Measured · Recognised. The discussion step shows only when there was one;
// the project steps only once a yes opened a project (before that, one "Project" step waits).
export function lifeSteps(c: ReducedCase, f: DayFmt, loop: MineLoop, locale: Locale = DEFAULT_LOCALE): Step[] {
  const t = withLocale(locale);
  const p = loop.project;
  const steps: Step[] = [
    step(t("cases.statusSent"), f(c.raisedDay), "done"),
    c.read !== null ? step(t("cases.statusRead"), f(c.read), "done") : step(t("cases.statusRead"), t("cases.whenPending"), "now"),
    ...(c.discussion ? [discussionStep(t, c, c.discussion, f, loop)] : []),
    decisionStep(t, c, f),
  ];
  if (c.decided?.answer === "no") return steps;
  if (!p) return c.decided ? steps : [...steps, step(t("cases.statusProject"), t("cases.whenAfterYes"), "todo")];
  steps.push(...workSteps(t, p, f), doneStep(t, p, f), measuredStep(t, p, f), recognisedStep(t, p, f));
  if (!p.stopped) return steps;
  const at = steps.findIndex((s) => s.tone !== "done");
  return [...steps.slice(0, at < 0 ? steps.length : at), step(t("cases.statusStopped"), f(p.stopped.day), "done")];
}
