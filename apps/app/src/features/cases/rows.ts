// How a day reads in a row, and the Overview: every case as one row with its steps. Facts in, sentences out - nothing here is
// stored. The rows of My cases are in ./mine.
import { currentSteps, type CaseStep } from "./steps";
import type { Me } from "@/features/auth/identity";
import { scoreCase, type Score } from "./score";
import { DEMO_CLOCK, type ClockSpec } from "@/features/clock";
import { CLOCK_EPOCH, dateOfWorkday } from "@/features/clock/calendar";
import { archiveOf, type ArchiveOutcome } from "./discussion";
import type { CaseKind, EventLog, Visibility } from "./events";
import type { ReducedCase } from "./reducer";
import { affectedOn, rescoresOn } from "./selectors";
import { createT, DEFAULT_LOCALE, INTL_LOCALE, translate, type Locale, type T } from "@/i18n";
import { formatDate } from "@/i18n/format";
import { DAY_MS } from "@/lib/utils/time";

// A day offset (0 = demo today) as a short date; 'today' / 'yesterday' near now.
export type DayFmt = (d: number) => string;

// In workdays mode a day is a working-day number: it shows as its calendar date, "Today" and
// "Yesterday" stay relative to the log's day (`demoDay` here is the log day in either mode).
export function dayFormatter(today: Date, demoDay: number, locale: Locale = DEFAULT_LOCALE, clock: ClockSpec = DEMO_CLOCK): DayFmt {
  return (d) => {
    const rel = d - demoDay;
    if (rel === 0) return translate(locale, "cases.dayToday");
    if (rel === -1) return translate(locale, "cases.dayYesterday");
    if (clock.mode === "workdays") {
      if (d < 1) return formatDate(locale, new Date(`${CLOCK_EPOCH}T12:00:00Z`), "dayMonth");
      return formatDate(locale, new Date(`${dateOfWorkday(d, clock.calendar)}T12:00:00Z`), "dayMonth");
    }
    const date = new Date(today);
    date.setDate(date.getDate() + d);
    return formatDate(locale, date, "dayMonth");
  };
}

// When something reached the inbox, by calendar day: the clock time today (only when the real time is
// known - the demo counts days, so a seed case says "Today"), "Yesterday", the weekday for the rest of
// the week, "5 Sept" earlier this year, "5 Sept 2025" before that.
export function sentLabel(sent: Date, now: Date, exact: boolean, locale: Locale = DEFAULT_LOCALE): string {
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((startOf(now) - startOf(sent)) / DAY_MS);
  // The viewer's own clock, like the day arithmetic above (not Europe/Berlin), so a stamp reads as it did.
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(INTL_LOCALE[locale], o).format(sent);
  if (diff <= 0) return exact ? fmt({ hour: "2-digit", minute: "2-digit" }) : translate(locale, "common.today");
  if (diff === 1) return translate(locale, "common.yesterday");
  if (diff < 7) return fmt({ weekday: "long" });
  if (sent.getFullYear() === now.getFullYear()) return fmt({ day: "numeric", month: "short" });
  return fmt({ day: "numeric", month: "short", year: "numeric" });
}

// One row of the employee's dashboard: every problem and idea in the company, as facts.
// `chain` is every desk it has been on, in order - the first assignee, each hand-over, and the
// automatic escalation if the promise was missed. The last name is where it is now.
type DashStage = "Sent" | "Read" | "Question" | "Approved" | "Declined" | "Building" | "Shipped";
export type DashRow = {
  id: string; kind: CaseKind; title: string; from: string; fromDept: string; mine: boolean; fresh: boolean;
  openDays: number; open: boolean; overdue: boolean; stage: DashStage; chain: string[]; escalated: boolean;
  affected: string[]; attachments: number; score: Score; sortDay: number;
  step: number; status: OverviewStatus; clock: number; paused: boolean;
  /** In a discussion (the open status says whose move; this says it is being talked over). */
  talk: boolean;
  /** Archived: became a project, or declined. Null while it is live. */
  archive: ArchiveOutcome | null;
};

// ── the Overview (Claude Design handoff "Overview") ──
// Five steps every case walks: raised, checked by the AI on the way in, on a lead's desk, decided,
// in progress. `step` is the one it is on; 5 = all done (shipped). The status says whose move it
// is - "move" only for the person who raised it, since the question is theirs to answer.
const OVERVIEW_KEYS = [
  "cases.overviewRaised", "cases.overviewAiCheck", "cases.overviewTeamLead", "cases.overviewDecision", "cases.overviewInProgress",
] as const;
export const overviewStepLabels = (locale: Locale = DEFAULT_LOCALE): string[] => OVERVIEW_KEYS.map((k) => translate(locale, k));
/** How many steps the Overview shows; their English labels are overviewStepLabels() (read at call time, src/i18n/load.ts). */
export const OVERVIEW_STEP_COUNT = OVERVIEW_KEYS.length;
export type OverviewStatus = "move" | "asked" | "replied" | "waiting" | "approved" | "declined" | "building" | "shipped";
/** `back`: sent back to the raiser (amber); `off`: not taken on (grey); `project`: it became a project (green). */
export type OverviewStep = { label: string; sub: string; tone: "done" | "now" | "todo" | "back" | "off" | "project" };

const overviewStep = (c: ReducedCase): number => (c.shipped ? 5 : c.building ? 4 : c.decided ? 3 : 2);

function overviewStatus(c: ReducedCase, mine: boolean): OverviewStatus {
  if (c.shipped) return "shipped";
  if (c.building) return "building";
  if (c.decided) return c.decided.answer === "yes" ? "approved" : "declined";
  if (c.status === "asked") return mine ? "move" : "asked";
  return c.question?.answer ? "replied" : "waiting";
}

/** The words under the five steps, dates from the case's own history. */
function stepSubs(t: T, c: ReducedCase, f: DayFmt, mine: boolean): string[] {
  const dec = c.decided, b = c.building, sh = c.shipped;
  const read = c.read !== null ? t("cases.subRead", { date: f(c.read) }) : null;
  const onDesk = (): string => {
    if (overviewStep(c) > 2) return read ?? t("cases.subPassedOn");
    if (c.status === "asked") return mine ? t("cases.statusQuestionForYou") : t("cases.subQuestionOut");
    return read ?? t("cases.subSince", { date: f(c.escalated?.day ?? c.handed[c.handed.length - 1]?.day ?? c.raisedDay) });
  };
  const decision = (): string => {
    if (dec) return t("cases.subDecided", { date: f(dec.day) });
    return c.overdue ? t("cases.subOverdue") : t("cases.subDue", { date: f(c.dueDay) });
  };
  const inProgress = (): string => {
    if (sh) return t("cases.subShipped", { date: f(sh.day) });
    if (b) return t("cases.subSince", { date: f(b.day) });
    return dec?.answer === "yes" ? t("cases.subNext") : "";
  };
  return [f(c.raisedDay), t("cases.subPassed", { date: f(c.raisedDay) }), onDesk(), decision(), inProgress()];
}

/** The desk's stage when it said something back: a send back or a no; null while there is nothing of the kind. */
function deskAnswer(t: T, c: ReducedCase, f: DayFmt, mine: boolean): OverviewStep | null {
  // Who and when stand in the raiser's box under the line (components/cases/RaiserStatus): for the raiser the stage only names it (DESIGN_RULES §9).
  const by = (name: string, day: number) => (mine ? "" : t("cases.subBy", { name, date: f(day) }));
  if (c.status === "asked" && c.question) return { label: t("cases.overviewSentBack"), sub: by(c.question.by, c.question.day), tone: "back" };
  const dec = c.decided;
  if (dec?.answer === "no" && dec.category !== null) return { label: t("cases.overviewNotTakenOn"), sub: by(dec.by, dec.day), tone: "off" };
  return null;
}

const waitsOn = (steps: readonly CaseStep[]) => steps.find((s) => s.answer === null || s.answer.answer === "no");

/** The steps before the yes as one stage: the one they wait on (nobody yet, or a no), or that all are done. */
function stepsStage(t: T, c: ReducedCase, steps: readonly CaseStep[]): OverviewStep {
  const allDone = { label: t("cases.overviewSteps"), sub: t("cases.subStepsDone", { n: steps.length }) };
  if (c.decided !== null) return { ...allDone, tone: c.decided.answer === "yes" ? "done" : "todo" };
  const waiting = waitsOn(steps);
  if (!waiting) return { ...allDone, tone: "done" };
  const approval = t(waiting.amountEur !== null ? "cases.overviewFunding" : "cases.overviewApproval");
  return {
    label: waiting.kind === "approval" ? approval : waiting.title || t("cases.overviewCheck"),
    sub: waiting.answer?.answer === "no" ? t("cases.subStepNo", { name: waiting.to }) : t("cases.subStepWaiting", { name: waiting.to || c.from }),
    tone: c.status === "asked" ? "todo" : "now",
  };
}

/** The project a yes opened, as the last stage: shipped, started on a day or still being set up. */
function projectStage(t: T, c: ReducedCase, f: DayFmt, startedDay: number | null): OverviewStep {
  const started = c.building?.day ?? startedDay;
  const open = started !== null ? t("cases.subStarted", { date: f(started) }) : t("cases.subSettingUp");
  return { label: t("cases.overviewProject"), sub: c.shipped ? t("cases.subShipped", { date: f(c.shipped.day) }) : open, tone: "project" };
}

// The tracker under an opened case: one line per step.
/** `startedDay`: the day the project its yes opened was started (Project.startedDay); null while it is being set up. */
export function overviewSteps(
  c: ReducedCase, f: DayFmt, mine: boolean, locale: Locale = DEFAULT_LOCALE, startedDay: number | null = null,
): OverviewStep[] {
  const t = createT(locale);
  const at = overviewStep(c), dec = c.decided;
  const subs = stepSubs(t, c, f, mine);
  const labels = overviewStepLabels(locale);
  const base: OverviewStep[] = labels.map((label, i) => ({ label, sub: subs[i], tone: i < at ? "done" : i === at ? "now" : "todo" }));
  // The way of 30 Nov 2026 (Kevin, nextup#1046), Paper "Progress · idea · Progress page": the desk's stage says a send back or a no, the steps
  // before the yes are a stage of their own between the desk and the decision, and a yes that opened a project ends in "Project".
  if (!c.steps) return base;
  const said = deskAnswer(t, c, f, mine);
  if (said) base[2] = said;
  const steps = currentSteps(c);
  if (steps.length > 0) {
    const working = dec === null && c.status !== "asked";
    // The desk's stage is done once the desk works the steps; the decision follows them.
    if (working && !said) base[2] = { ...base[2], tone: "done" };
    base.splice(3, 0, stepsStage(t, c, steps));
    if (working) base[4] = { ...base[4], tone: waitsOn(steps) ? "todo" : "now" };
  }
  const openedProject = dec?.answer === "yes" && !!dec.projectId;
  // Five stages, as Paper has them: with a step stage, "In progress" stays out until the work began.
  if (base.length > 5 && !c.building && !c.shipped && !openedProject) base.pop();
  if (openedProject) {
    // The yes is the last step's end, the project its own stage (Paper "KEEP · Progress · now a project"): five stages, so "Decision" gives way.
    if (base.length > 5) base.splice(base.length - 2, 1);
    base[base.length - 1] = projectStage(t, c, f, startedDay);
  }
  if (dec?.answer === "no") for (let i = 3; i < base.length; i++) base[i] = { ...base[i], sub: t("cases.subNotReached"), tone: "todo" };
  return base;
}

// What the raise event carried beyond the case fields: who else is affected, how many screenshots,
// and who the raiser lets see it (none = the old rule).
export function raisedWith(c: ReducedCase): { affected: string[]; attachments: number; visibility: Visibility | null; seenBy: string[] } {
  const p = c.history.find((e) => e.type === "case.raised")?.payload;
  return { affected: p?.affected ?? [], attachments: p?.attachments ?? 0, visibility: p?.visibility ?? null, seenBy: p?.seenBy ?? [] };
}

export function dashboardRow(c: ReducedCase, promiseDays: number, me: Me, log?: EventLog): DashRow {
  const raised = raisedWith(c);
  // Named when raised, plus everyone who pressed "this affects me too" since.
  const affected = [...raised.affected, ...(log ? affectedOn(log, c.id).map((a) => a.name) : []).filter((n) => !raised.affected.includes(n))];
  const attachments = raised.attachments;
  const updates = log ? rescoresOn(log, c.id).length : 0;
  const stage: DashStage = c.shipped ? "Shipped" : c.building ? "Building" : c.decided ? (c.decided.answer === "yes" ? "Approved" : "Declined")
    : c.status === "asked" ? "Question" : c.read !== null ? "Read" : "Sent";
  const chain = [c.handed.length ? c.handed[0].from : c.assignee, ...c.handed.map((h) => h.to)];
  if (c.escalated) chain.push(c.escalated.to);
  const mine = me.userId !== null && c.fromUserId === me.userId;
  return {
    id: c.id, kind: c.kind, title: c.title, from: c.from, fromDept: c.fromDept, mine, fresh: !c.seed && c.age === 0,
    openDays: c.age, open: c.open, overdue: c.overdue, stage, chain, escalated: !!c.escalated, affected, attachments,
    score: scoreCase({ ...c, affected: affected.length, evidence: attachments, updates }, promiseDays), sortDay: c.raisedDay,
    step: overviewStep(c), status: overviewStatus(c, mine), clock: c.clock, paused: c.status === "asked",
    talk: c.status === "discussion", archive: archiveOf(c),
  };
}
