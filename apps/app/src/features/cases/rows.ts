// "My cases" rows: facts in, sentences out. Port of mineRow / cosignRow in legacy/demo/js/dashboard.js.
// Nothing here is stored - every string is rebuilt from the reduced case at render time.
import { currentSteps, type CaseStep } from "./steps";
import { returnedRun } from "@/features/approvals/steps";
import type { Me } from "@/features/auth/identity";
import { scoreCase, type Score } from "@/features/scoring";
import { LOOP_DEFAULTS, type LoopRules } from "@/features/loop/rules";
import { projectLabel } from "@/features/projects/selectors";
import type { ReducedProject } from "@/features/projects/types";
import { DEMO_CLOCK, type ClockSpec } from "@/features/clock";
import { CLOCK_EPOCH, dateOfWorkday } from "@/features/clock/calendar";
import { archiveOf, type ArchiveOutcome } from "./discussion";
import type { CaseKind, EventLog, Visibility } from "./events";
import { noCategoryLabel } from "./no";
import { noBlockOf, expectedByDay, decidedWhileAsked } from "./raiser-view";
import type { ReducedCase, ReducedIdea } from "./reducer";
import { affectedOn, rescoresOn, type JourneyStage } from "./selectors";
import { createT, DEFAULT_LOCALE, INTL_LOCALE, translate, type Locale, type MessageKey, type T } from "@/i18n";
import { days, formatDate } from "@/i18n/format";

type LT = T & { locale: Locale };
/** The translator of a locale that also remembers which locale it speaks. */
const withLocale = (locale: Locale): LT => Object.assign(createT(locale), { locale });

export type StepTone = "done" | "now" | "late" | "todo";
export type Step = { label: string; when: string; tone: StepTone };
export type MineStatus = "Shipped" | "Building" | "Approved" | "Declined" | "Question for you" | "Sent" | "Merged" | LifeStatus | ReducedIdea["status"];
// The second half of the loop (docs/plans/2026-10-15_idea-to-project.md): a discussion before the
// decision, and the project a yes opens - planned, worked on, done, measured, recognised (or stopped).
export type LifeStatus = "In discussion" | "Planning" | "In progress" | "Done" | "Measured" | "Recognised" | "Stopped" | "Withdrawn";
const PROJECT_STATUS_KEY: Record<ReducedProject["status"], MessageKey> = {
  planning: "cases.statusPlanning", running: "cases.statusInProgress", measuring: "cases.statusDone",
  measured: "cases.statusMeasured", recognised: "cases.statusRecognised", stopped: "cases.statusStopped",
};
const PROJECT_STATUS_LOWER: Record<ReducedProject["status"], MessageKey> = {
  planning: "cases.statusLowerPlanning", running: "cases.statusLowerInProgress", measuring: "cases.statusLowerDone",
  measured: "cases.statusLowerMeasured", recognised: "cases.statusLowerRecognised", stopped: "cases.statusLowerStopped",
};
/** The project status as a row shows it; English by default, the locale's text when given. */
export const projectStatus = (status: ReducedProject["status"], locale: Locale = DEFAULT_LOCALE): LifeStatus =>
  translate(locale, PROJECT_STATUS_KEY[status]) as LifeStatus;
export const PROJECT_STATUS: Record<ReducedProject["status"], LifeStatus> = {
  planning: projectStatus("planning"), running: projectStatus("running"), measuring: projectStatus("measuring"),
  measured: projectStatus("measured"), recognised: projectStatus("recognised"), stopped: projectStatus("stopped"),
};

export type MineRow = {
  id: string; kind: "case" | "idea"; sortDay: number; title: string; status: MineStatus; overdue: boolean;
  canReply: boolean; replyTo: string; submitted: string; clock: string; steps: Step[];
  reply: string; replyBy: string; outcome: string; outcomeNote: string;
  /** The project a yes opened, when the case became one. */
  project: { id: string; label: string; title: string } | null;
};

// What mineRow needs to follow a case past the decision: the company's rules and the project, if any.
export type MineLoop = { rules: Pick<LoopRules, "discussMaxRounds"> & Partial<Pick<LoopRules, "appealDays">>; project: ReducedProject | null };

// A day offset (0 = demo today) as a short date; 'today' / 'yesterday' near now.
export type DayFmt = (d: number) => string;

// In workdays mode a day is a working-day number (CLK/D9): it shows as its calendar date, "Today" and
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
  const diff = Math.round((startOf(now) - startOf(sent)) / 864e5);
  // The viewer's own clock, like the day arithmetic above (not Europe/Berlin), so a stamp reads as it did.
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(INTL_LOCALE[locale], o).format(sent);
  if (diff <= 0) return exact ? fmt({ hour: "2-digit", minute: "2-digit" }) : translate(locale, "common.today");
  if (diff === 1) return translate(locale, "common.yesterday");
  if (diff < 7) return fmt({ weekday: "long" });
  if (sent.getFullYear() === now.getFullYear()) return fmt({ day: "numeric", month: "short" });
  return fmt({ day: "numeric", month: "short", year: "numeric" });
}

const step = (label: string, when: string, tone: StepTone): Step => ({ label, when, tone });

// Who owes what, shared by the plain and the life row.
function waitingClock(t: LT, c: ReducedCase, f: DayFmt, P: number, q: ReducedCase["question"]): string {
  return c.status === "asked" && q ? t("cases.clockAsked", { by: q.by, date: f(q.day) })
    : c.overdue ? [t("cases.clockOverdue", { clock: c.clock, late: days(t.locale, c.clock - P) }), ...(c.escalated ? [t("cases.clockMoved", { to: c.escalated.to })] : [])].join(" ")
      : c.read !== null ? t("cases.clockRead", { who: c.assignee, date: f(c.read), due: f(c.dueDay) })
        : t("cases.clockSentTo", { who: c.assignee, due: f(c.dueDay) });
}

function answeredClock(t: LT, c: ReducedCase, dec: NonNullable<ReducedCase["decided"]>): string {
  const params = { answer: t(dec.answer === "yes" ? "cases.answerYes" : "cases.answerNo"), days: days(t.locale, c.clock), reason: dec.reason ?? "" };
  return t(dec.reason ? "cases.clockAnsweredWhy" : "cases.clockAnswered", params);
}

/**
 * The reply of a decision, one line per fact (SEE D12, D14): "Decided before your answer" when the desk did not wait for it; a yes in the desk's own
 * words; a no as its category and reason, what would make it a yes, the day it comes back and where the second look stands (features/cases/raiser-view).
 */
function decidedReply(t: LT, c: ReducedCase, dec: NonNullable<ReducedCase["decided"]>, f: DayFmt, day: number, appealDays: number): string {
  const lines: string[] = decidedWhileAsked(c) ? [t("caseSee.decidedBeforeAnswer")] : [];
  if (dec.answer === "yes") return [...lines, dec.note || t("cases.replyYes")].join("\n");
  const nb = noBlockOf(c, day, appealDays);
  if (nb === null) return [...lines, dec.reason ? t("cases.replyNoWhy", { reason: dec.reason }) : t("cases.replyNo")].join("\n");
  lines.push(`${t(nb.categoryLabel)}${nb.reason.trim() ? ": " + nb.reason.trim() : ""}`);
  if (nb.changeIf.trim()) lines.push(`${t("caseNo.changeIfLabel")}: ${nb.changeIf.trim()}`);
  if (nb.revisitDay !== null) lines.push(t("caseSee.revisitOn", { date: f(nb.revisitDay) }));
  const sl = nb.secondLook;
  if (sl.state === "asked" && sl.askedDay !== null) lines.push(t("caseSee.secondLookAsked", { date: f(sl.askedDay) }));
  else if (sl.answer !== null) lines.push(sl.answer.uphold ? t("caseSee.secondLookKept", { reason: sl.answer.reason }) : t("caseSee.secondLookReopened"));
  return lines.join("\n");
}

// One case, seen by the person who raised it.
export function mineRow(c: ReducedCase, day: number, f: DayFmt, promiseDays: number, outcomeDays: number, loop?: MineLoop, locale: Locale = DEFAULT_LOCALE): MineRow {
  const P = promiseDays;
  const t = withLocale(locale);
  // The whole life, once the loop is on - except old seed cases that went straight to a build.
  if (c.withdrawn) return withdrawnRow(c, f, t);
  if (c.merged) return mergedRow(c, f, t);
  const appealDays = loop?.rules.appealDays ?? LOOP_DEFAULTS.appealDays;
  if (loop && !c.building && !c.shipped) return lifeRow(c, day, f, P, loop, t);
  const deputy = c.route ? (c.assigneeRoleId !== null && c.assigneeRoleId === c.route.ownerRoleId ? c.route.deputy : c.route.owner.name) : t("cases.deputyFallback");
  const q = c.question, dec = c.decided, b = c.building, sh = c.shipped;
  const buildDay = b ? Math.min(b.days, day - b.day) : 0;
  const status = (sh ? t("cases.statusShipped") : b ? t("cases.statusBuilding") : dec ? t(dec.answer === "yes" ? "cases.statusApproved" : "cases.statusDeclined") : c.status === "asked" ? t("cases.statusQuestionForYou") : t("cases.statusSent")) as MineStatus;
  const steps: Step[] = [
    step(t("cases.statusSent"), f(c.raisedDay), "done"),
    step(t("cases.statusReadByHuman"), c.read !== null ? f(c.read) : t("cases.whenPending"), c.read !== null ? "done" : "now"),
    dec ? step(t("cases.statusDecided"), f(dec.day), "done")
      : c.status === "asked" ? step(t("cases.statusDecided"), t("cases.whenQuestionForYou"), "now")
        : c.overdue ? step(t("cases.statusDecided"), t("cases.whenOverdue"), "late")
          : step(t("cases.statusDecided"), t("cases.whenDue", { date: f(c.dueDay) }), c.read !== null ? "now" : "todo"),
    sh ? step(t("cases.statusShipped"), f(sh.day), "done")
      : b ? step(t("cases.statusShipped"), t("cases.whenDue", { date: f(b.day + b.days) }), "now")
        : step(t("cases.statusShipped"), "—", "todo"),
  ];
  const clock = sh ? t("cases.clockShipped", { days: days(locale, c.clock), date: f(sh.day) })
    : b ? t("cases.clockBuilding", { days: days(locale, c.clock), date: f(b.day), day: buildDay, total: b.days })
      : dec ? answeredClock(t, c, dec)
        : waitingClock(t, c, f, P, q);
  const answered = !!(q && q.answer && !dec);
  const last = c.handed[c.handed.length - 1];
  const reply = dec ? decidedReply(t, c, dec, f, day, appealDays)
    : c.status === "asked" && q ? t("cases.quoted", { text: q.text || t("cases.replyQuestionDefault") })
      : answered && q && q.answer ? t("cases.replyAnswered", { question: q.text || t("cases.replyQuestionShort"), answer: q.answer.text })
        : q && q.unanswered !== null ? t("cases.replyUnanswered", { question: q.text || t("cases.replyQuestionShort") })
        : last ? (last.why === "vacant" ? t("cases.replyHandedVacant", { to: c.assignee, date: f(last.day) }) : t("cases.replyHanded", { from: last.from, to: c.assignee, date: f(last.day) }))
          : t("cases.replyNone", { who: c.assignee, deputy });
  const replyBy = dec ? dec.by + " · " + f(dec.day)
    : c.status === "asked" && q ? q.by + " · " + f(q.day)
      : answered && q && q.answer ? t("cases.replyByAnswered", { by: q.by, date: f(q.day), answerDate: f(q.answer.day) })
        : t("cases.replyByClock", { days: P, date: f(c.raisedDay) });
  return {
    id: c.id, kind: "case", sortDay: c.raisedDay, title: c.title, status, overdue: c.overdue,
    canReply: c.status === "asked", replyTo: q ? q.by : "",
    submitted: t("cases.submitted", { date: f(c.raisedDay), from: c.from }),
    clock, steps, reply, replyBy,
    outcome: sh ? sh.outcome : b && b.expected ? t("cases.outcomeExpected", { text: b.expected }) : t("cases.whenPending"),
    outcomeNote: sh ? sh.outcomeNote : b ? t("cases.outcomeNoteBuild", { days: outcomeDays }) : t("cases.outcomeNoteLater", { days: outcomeDays }),
    project: null,
  };
}

// "better (42 → 31 min)": the latest measure against the baseline, as the verdict says it.
export function measuredLabel(p: Pick<ReducedProject, "baseline" | "measures" | "verdict">, locale: Locale = DEFAULT_LOCALE): string {
  const m = p.measures[p.measures.length - 1];
  if (!m) return p.verdict ?? translate(locale, "cases.whenNotMeasured");
  const b = p.baseline && !p.baseline.none ? p.baseline : null;
  return m.verdict + (b ? " (" + b.value + " → " + m.value + (b.unit ? " " + b.unit : "") + ")" : "");
}

// The life of one case, one step each: Sent · Read · In discussion · Approved · Planning ·
// In progress · Done · Measured · Recognised. The discussion step shows only when there was one;
// the project steps only once a yes opened a project (before that, one "Project" step waits).
export function lifeSteps(c: ReducedCase, f: DayFmt, loop: MineLoop, locale: Locale = DEFAULT_LOCALE): Step[] {
  const t = withLocale(locale);
  const dec = c.decided, talk = c.discussion, p = loop.project;
  const steps: Step[] = [
    step(t("cases.statusSent"), f(c.raisedDay), "done"),
    step(t("cases.statusRead"), c.read !== null ? f(c.read) : t("cases.whenPending"), c.read !== null ? "done" : "now"),
  ];
  if (talk) {
    const last = talk.rounds[talk.rounds.length - 1];
    const n = Math.max(1, talk.rounds.length);
    const label = t("cases.statusInDiscussion");
    steps.push(dec ? step(label, t("cases.whenRounds", { count: n }), "done")
      : talk.ready && last ? step(label, t("cases.whenReady", { date: f(last.day) }), "done")
        : step(label, t("cases.whenRound", { round: Math.max(1, talk.round), max: loop.rules.discussMaxRounds, date: f(c.dueDay) }), c.overdue ? "late" : "now"));
  }
  const decided = t("cases.statusDecided");
  steps.push(dec ? step(t(dec.answer === "yes" ? "cases.statusApproved" : "cases.statusDeclined"), f(dec.day), "done")
    : c.status === "asked" ? step(decided, t("cases.whenQuestionForYou"), "now")
      : talk ? step(decided, talk.ready ? t("cases.whenDueNow") : t("cases.whenAfterDiscussion"), talk.ready ? "now" : "todo")
        : c.overdue ? step(decided, t("cases.whenOverdue"), "late")
          : step(decided, t("cases.whenDue", { date: f(c.dueDay) }), c.read !== null ? "now" : "todo"));
  if (dec?.answer === "no") return steps;
  if (!p) {
    if (!dec) steps.push(step(t("cases.statusProject"), t("cases.whenAfterYes"), "todo"));
    return steps;
  }
  const doneSteps = p.steps.filter((s) => s.column === "done").length;
  const started = p.startedDay !== null, done = p.doneDay !== null, measured = p.measures.length > 0;
  const now = (on: boolean): StepTone => (on && p.overdue ? "late" : "now");
  steps.push(
    step(t("cases.statusPlanning"), started ? f(p.openedDay) : t("cases.whenSince", { date: f(p.openedDay) }), started ? "done" : now(p.status === "planning")),
    step(t("cases.statusInProgress"), !started ? "—" : p.steps.length ? t("cases.whenSteps", { done: doneSteps, total: p.steps.length }) : t("cases.whenSince", { date: f(p.startedDay ?? p.openedDay) }), done ? "done" : started ? "now" : "todo"),
    step(t("cases.statusDone"), done ? f(p.doneDay ?? 0) : "—", done ? "done" : "todo"),
    step(t("cases.statusMeasured"), measured ? measuredLabel(p, locale) : done && p.dueDay !== null ? t("cases.whenDue", { date: f(p.dueDay) }) : "—", measured ? "done" : done ? now(p.status === "measuring") : "todo"),
    step(t("cases.statusRecognised"), p.reward ? f(p.reward.day) : p.rewardDue ? t("cases.whenDueBare") : "—", p.reward ? "done" : p.rewardDue ? "now" : "todo"),
  );
  if (p.stopped) {
    const at = steps.findIndex((s) => s.tone !== "done");
    return [...steps.slice(0, at < 0 ? steps.length : at), step(t("cases.statusStopped"), f(p.stopped.day), "done")];
  }
  return steps;
}

export type JourneyNames = { roleTitle: (roleId: string | null) => string; caseTitle?: (id: string) => string | null };

const STAGE_LABEL: Record<Exclude<JourneyStage["id"], "review" | "approval">, MessageKey> = {
  raised: "caseSee.stageRaised", desk: "caseSee.stageDesk", discussion: "caseSee.stageDiscussion", decision: "caseSee.stageDecision", project: "caseSee.stageProject",
};
const PROJECT_LABEL: Record<Extract<NonNullable<JourneyStage["outcome"]>, { kind: "project" }>["status"], MessageKey> = {
  settingUp: "caseSee.projectSettingUp", started: "caseSee.projectStarted", done: "caseSee.projectDone", measured: "caseSee.projectMeasured",
  recognised: "caseSee.projectRecognised", stopped: "caseSee.projectStopped",
};

/**
 * The track of My cases for one case (SEE D11, D13): one step per stage of the journey - raised, the desk with its role, the discussion, the decision with its
 * outcome or the day it is expected, the project with its status. A stage that does not apply reads "Not needed"; the words come from the catalog.
 */
export function journeySteps(stages: readonly JourneyStage[], f: DayFmt, names: JourneyNames, locale: Locale = DEFAULT_LOCALE): Step[] {
  const t = withLocale(locale);
  const talk = stages.find((x) => x.id === "discussion");
  return stages.map((s): Step => {
    const role = s.roleId !== null ? names.roleTitle(s.roleId) : "";
    // The review and the approvals name their role in the words themselves (plan GAT, D31): 'With {role}', 'Approval: {role}'.
    const label = s.id === "review" ? (role ? t("approvals.reviewStage", { role }) : t("approvals.reviewStage", { role: "" }).trim())
      : s.id === "approval" ? (role ? t("approvals.stepRole", { role }) : t("approvals.waitsForApproval"))
      : role ? `${t(STAGE_LABEL[s.id])} · ${role}` : t(STAGE_LABEL[s.id]);
    const tone: StepTone = s.state === "skipped" ? "todo" : s.state;
    const o = s.outcome;
    let when: string;
    if (s.state === "skipped") when = t("caseSee.outcomeNotNeeded");
    else if (o?.kind === "cameBack") when = t("caseSee.outcomeCameBack", { date: f(o.day) });
    else if (o?.kind === "forwarded") when = s.day !== null ? f(s.day) : "—";
    else if (o?.kind === "sentBack") when = t("approvals.stepBack");
    else if (o?.kind === "reviewEnded") when = "—";
    else if (o?.kind === "provisional") when = `${t("approvals.yesIfApproved")} · ${f(s.day ?? 0)}`;
    else if (o?.kind === "approved") when = `${t("approvals.stepYes")} · ${f(s.day ?? 0)}`;
    else if (o?.kind === "refused") when = `${t("approvals.stepNo")} · ${f(s.day ?? 0)}`;
    else if (s.id === "approval" && s.dueDay !== null) when = t("approvals.stepDue", { date: f(s.dueDay) });
    else if (o?.kind === "yes") when = `${t("caseSee.outcomeYes")} · ${f(s.day ?? 0)}`;
    else if (o?.kind === "no") when = `${t("caseSee.outcomeNo", { category: t(noCategoryLabel(o.category)) })} · ${f(s.day ?? 0)}`;
    else if (o?.kind === "withdrawn") when = `${t("caseSee.outcomeWithdrawn")} · ${f(s.day ?? 0)}`;
    else if (o?.kind === "merged") when = `${t("caseSee.outcomeMerged", { title: names.caseTitle?.(o.into) ?? o.into })} · ${f(s.day ?? 0)}`;
    else if (o?.kind === "project") when = `${t(PROJECT_LABEL[o.status])}${s.day !== null ? " · " + f(s.day) : ""}`;
    else if (s.id === "raised") when = f(s.day ?? 0);
    else if (s.id === "decision" && s.state !== "done" && s.dueDay !== null && talk && (talk.state === "now" || talk.state === "late" || (talk.state === "done" && s.state === "now"))) {
      when = t(talk.state === "late" ? "caseSee.decisionExpectedLate" : "caseSee.decisionExpected", { date: f(s.dueDay) });
    }
    else if (s.id === "discussion" && s.day !== null) when = s.state === "done" ? f(s.day) : t("cases.whenSince", { date: f(s.day) });
    else if (s.state === "done") when = s.day !== null ? f(s.day) : "—";
    else if (s.state === "late") when = t("cases.whenOverdue");
    else if (s.dueDay !== null) when = t("cases.whenDue", { date: f(s.dueDay) });
    else when = "—";
    return step(label, when, tone);
  });
}

/** An idea the raiser took back (decision Q1.14): the steps up to that day, then "Withdrawn". */
function withdrawnRow(c: ReducedCase, f: DayFmt, t: LT): MineRow {
  const w = c.withdrawn as NonNullable<ReducedCase["withdrawn"]>;
  return {
    id: c.id, kind: "case", sortDay: c.raisedDay, title: c.title, status: t("cases.statusWithdrawn") as MineStatus, overdue: false,
    canReply: false, replyTo: "",
    submitted: t("cases.submitted", { date: f(c.raisedDay), from: c.from }),
    clock: t("cases.clockWithdrawn", { date: f(w.day) }),
    steps: [
      step(t("cases.statusSent"), f(c.raisedDay), "done"),
      ...(c.read !== null ? [step(t("cases.statusReadByHuman"), f(c.read), "done")] : []),
      step(t("cases.statusWithdrawn"), f(w.day), "done"),
    ],
    reply: w.note ? t("cases.quoted", { text: w.note }) : t("cases.replyWithdrawn"), replyBy: w.by + " · " + f(w.day),
    outcome: "—", outcomeNote: "", project: null,
  };
}

/** "Decision expected by {date}", or past that day "Decision was expected by {date}" (D13). */
function expectedLine(t: LT, c: ReducedCase, day: number, f: DayFmt): string {
  const by = expectedByDay(c) ?? c.dueDay;
  return t(day > by ? "caseSee.decisionExpectedLate" : "caseSee.decisionExpected", { date: f(by) });
}

/** A case closed as a duplicate of another (SEE D17): the steps up to the merge day, then "Merged". The target's title is the caller's to name. */
function mergedRow(c: ReducedCase, f: DayFmt, t: LT, title: string = c.merged?.into ?? ""): MineRow {
  const m = c.merged as NonNullable<ReducedCase["merged"]>;
  return {
    id: c.id, kind: "case", sortDay: c.raisedDay, title: c.title, status: "Merged", overdue: false,
    canReply: false, replyTo: "",
    submitted: t("cases.submitted", { date: f(c.raisedDay), from: c.from }),
    clock: t("caseSee.mergedInto", { title }),
    steps: [
      step(t("cases.statusSent"), f(c.raisedDay), "done"),
      ...(c.read !== null ? [step(t("cases.statusReadByHuman"), f(c.read), "done")] : []),
      step(t("caseSee.statusMerged"), f(m.day), "done"),
    ],
    reply: m.note ? t("cases.quoted", { text: m.note }) : t("caseSee.mergedInto", { title }), replyBy: m.by + " · " + f(m.day),
    outcome: "—", outcomeNote: "", project: null,
  };
}

function lifeRow(c: ReducedCase, day: number, f: DayFmt, P: number, loop: MineLoop, t: LT): MineRow {
  const dec = c.decided, talk = c.discussion, q = c.question, p = loop.project;
  const locale = t.locale;
  const status = (p && dec?.answer === "yes" ? projectStatus(p.status, locale)
    : dec ? t(dec.answer === "yes" ? "cases.statusApproved" : "cases.statusDeclined")
      : c.status === "approval" ? t("approvals.waitsForApproval") // a 'Yes, if approved' waits for its approvals (plan GAT, D21)
      : c.status === "discussion" ? t("cases.statusInDiscussion") : c.status === "asked" ? t("cases.statusQuestionForYou") : t("cases.statusSent")) as MineStatus;
  const last = talk?.rounds[talk.rounds.length - 1];
  const round = talk ? t("cases.roundOf", { round: Math.max(1, talk.round), max: loop.rules.discussMaxRounds }) : "";
  const named = p ? projectLabel(p) + " " + p.title : "";
  const doneSteps = p ? p.steps.filter((s) => s.column === "done").length : 0;
  const progress = !p ? "" : p.status === "running" && p.steps.length ? t("cases.progressSteps", { done: doneSteps, total: p.steps.length })
    : p.status === "measured" || p.status === "recognised" ? ": " + measuredLabel(p, locale) + "." : t("cases.progressNone");
  const clock = p && dec ? (p.stopped ? t("cases.clockStopped", { named, date: f(p.stopped.day), why: p.stopped.why })
      : t("cases.clockProject", { date: f(dec.day), by: dec.by, named, status: translate(locale, PROJECT_STATUS_LOWER[p.status]), progress, lead: p.lead }))
    : dec ? answeredClock(t, c, dec)
      : c.status === "approval" ? (returnedRun(c) !== null ? t("approvals.backWithYou") : t("approvals.waitsForApproval")) // one no returned it (decision B)
      : talk ? (talk.ready ? t("cases.clockTalkReady", { who: c.assignee })
        // The raiser reads the day the decision is expected, not the next check-in (SEE D13).
        : `${t("cases.statusInDiscussion")} · ${round} · ${expectedLine(t, c, day, f)}.`)
        : waitingClock(t, c, f, P, q);
  const answered = !!(q && q.answer && !dec);
  const hand = c.handed[c.handed.length - 1];
  const reply = dec ? decidedReply(t, c, dec, f, day, loop.rules.appealDays ?? LOOP_DEFAULTS.appealDays)
    : last ? last.note || (last.next === "decide" ? t("cases.replyReady") : t("cases.replyAnotherRound"))
      : talk ? (talk.missing ? t("cases.replyMissing", { text: talk.missing }) : t("cases.replyAsked", { count: talk.invited.length }))
        : c.status === "asked" && q ? t("cases.quoted", { text: q.text || t("cases.replyQuestionDefault") })
          : answered && q && q.answer ? t("cases.replyAnswered", { question: q.text || t("cases.replyQuestionShort"), answer: q.answer.text })
        : q && q.unanswered !== null ? t("cases.replyUnanswered", { question: q.text || t("cases.replyQuestionShort") })
            : hand ? (hand.why === "vacant" ? t("cases.replyHandedVacant", { to: c.assignee, date: f(hand.day) }) : t("cases.replyHanded", { from: hand.from, to: c.assignee, date: f(hand.day) }))
              : t("cases.replyNoneOn", { who: c.assignee });
  const replyBy = dec ? dec.by + " · " + f(dec.day)
    : last ? t("cases.replyByCheckin", { by: last.by, round: last.round, date: f(last.day) })
      : talk ? talk.by + " · " + f(talk.startedDay) + (talk.invited.length ? t("cases.replyByWith", { names: talk.invited.join(", ") }) : "")
        : c.status === "asked" && q ? q.by + " · " + f(q.day)
          : answered && q && q.answer ? t("cases.replyByAnswered", { by: q.by, date: f(q.day), answerDate: f(q.answer.day) })
            : t("cases.replyByClock", { days: P, date: f(c.raisedDay) });
  const measured = p && p.measures.length ? measuredLabel(p, locale) : null;
  return {
    id: c.id, kind: "case", sortDay: c.raisedDay, title: c.title, status, overdue: c.overdue || !!p?.overdue,
    canReply: c.status === "asked", replyTo: q ? q.by : "",
    submitted: t("cases.submitted", { date: f(c.raisedDay), from: c.from }),
    clock, steps: lifeSteps(c, f, loop, locale), reply, replyBy,
    outcome: measured ?? t("cases.whenPending"), outcomeNote: measured ? t("cases.outcomeAgainstBaseline") : t("cases.outcomeAfterProject"),
    project: p ? { id: p.id, label: projectLabel(p), title: p.title } : null,
  };
}

// An idea I co-signed, as a row in My cases.
// `me` finds the co-sign by user id; the label shown is the one the co-sign was posted under.
export function cosignRow(i: ReducedIdea, day: number, f: DayFmt, me: Me, promiseDays: number, locale: Locale = DEFAULT_LOCALE): MineRow {
  const P = promiseDays;
  const t = withLocale(locale);
  const cs = me.userId === null ? undefined : i.cosigners.find((x) => x.userId === me.userId);
  const handle = cs?.name ?? "";
  const since = cs ? cs.day : 0;
  const waiting = i.status === translate(DEFAULT_LOCALE, "cases.statusAwaitingDecision"), late = waiting && i.wait > P, ap = i.approved;
  const raised = day - (i.wait || 0), lead = i.team[0] === "—" ? t("cases.proposer") : i.team[0];
  const expected = i.expected || "";
  return {
    id: i.id, kind: "idea", sortDay: since, title: i.title, status: i.status, overdue: late,
    canReply: false, replyTo: "",
    submitted: t("cases.cosigned", { date: f(since), handle }),
    clock: ap ? t("cases.cosignApproved", { date: f(ap.day), by: ap.by }) + (i.team[0] !== "—" ? " " + t("cases.cosignTeam", { names: i.team.filter((n) => n !== "Anonymous").join(", ") }) : "")
      : waiting ? t("cases.cosignWaiting", { n: i.wait }) + (late ? " — " + t("cases.cosignLate", { n: i.wait - P }) : ". " + t("cases.cosignOwed", { date: f(raised + P) }))
        : i.status === "Shipped" ? t("cases.cosignShipped", { text: expected }) : i.status + ". " + expected,
    steps: [
      step(t("cases.statusSent"), f(raised), "done"),
      step(t("cases.statusReadByHuman"), f(raised + 1), "done"),
      ap ? step(t("cases.statusDecided"), f(ap.day), "done")
        : waiting ? (late ? step(t("cases.statusDecided"), t("cases.whenOverdue"), "late") : step(t("cases.statusDecided"), t("cases.whenDue", { date: f(raised + P) }), "now"))
          : step(t("cases.statusDecided"), "—", i.status === "Unfunded" ? "todo" : "done"),
      i.status === "Shipped" ? step(t("cases.statusShipped"), t("cases.whenLive"), "done") : step(t("cases.statusShipped"), "—", "todo"),
    ],
    reply: i.teamNote, replyBy: t("cases.proposerSuffix", { lead }),
    outcome: ap ? t("cases.outcomeApproved") : i.status === "Shipped" ? i.expected : t("cases.whenPending"),
    outcomeNote: i.upside && i.upside !== "not modelled" ? t("cases.upsideExpected", { text: i.upside }) + (ap || i.status === "Shipped" ? "" : t("cases.upsideIfApproved")) : t("cases.upsideUnknown"),
    project: null,
  };
}

// One row of the employee's dashboard: every problem and idea in the company, as facts.
// `chain` is every desk it has been on, in order - the first assignee, each hand-over, and the
// automatic escalation if the promise was missed. The last name is where it is now.
export type DashStage = "Sent" | "Read" | "Question" | "Approved" | "Declined" | "Building" | "Shipped";
export type DashRow = {
  id: string; kind: CaseKind; title: string; from: string; fromDept: string; mine: boolean; fresh: boolean;
  openDays: number; open: boolean; overdue: boolean; stage: DashStage; chain: string[]; escalated: boolean; affected: string[]; attachments: number; score: Score; sortDay: number;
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
const OVERVIEW_KEYS = ["cases.overviewRaised", "cases.overviewAiCheck", "cases.overviewTeamLead", "cases.overviewDecision", "cases.overviewInProgress"] as const;
export const overviewStepLabels = (locale: Locale = DEFAULT_LOCALE): string[] => OVERVIEW_KEYS.map((k) => translate(locale, k));
export const OVERVIEW_STEPS: readonly string[] = overviewStepLabels();
export type OverviewStatus = "move" | "asked" | "replied" | "waiting" | "approved" | "declined" | "building" | "shipped";
/** `back`: sent back to the raiser (amber); `off`: not taken on (grey); `project`: it became a project (green). */
export type OverviewStep = { label: string; sub: string; tone: "done" | "now" | "todo" | "back" | "off" | "project" };

export const overviewStep = (c: ReducedCase): number => (c.shipped ? 5 : c.building ? 4 : c.decided ? 3 : 2);

export function overviewStatus(c: ReducedCase, mine: boolean): OverviewStatus {
  if (c.shipped) return "shipped";
  if (c.building) return "building";
  if (c.decided) return c.decided.answer === "yes" ? "approved" : "declined";
  if (c.status === "asked") return mine ? "move" : "asked";
  return c.question?.answer ? "replied" : "waiting";
}

// The tracker under an opened case: one line per step, dates from the case's own history.
/** `startedDay`: the day the project its yes opened was started (Project.startedDay); null while it is being set up. */
export function overviewSteps(c: ReducedCase, f: DayFmt, mine: boolean, locale: Locale = DEFAULT_LOCALE, startedDay: number | null = null): OverviewStep[] {
  const t = createT(locale);
  const at = overviewStep(c), dec = c.decided, b = c.building, sh = c.shipped;
  const landed = c.escalated?.day ?? c.handed[c.handed.length - 1]?.day ?? c.raisedDay;
  const read = c.read !== null ? t("cases.subRead", { date: f(c.read) }) : null;
  const subs = [
    f(c.raisedDay),
    t("cases.subPassed", { date: f(c.raisedDay) }),
    at > 2 ? read ?? t("cases.subPassedOn") : c.status === "asked" ? (mine ? t("cases.statusQuestionForYou") : t("cases.subQuestionOut")) : read ?? t("cases.subSince", { date: f(landed) }),
    dec ? t("cases.subDecided", { date: f(dec.day) }) : c.overdue ? t("cases.subOverdue") : t("cases.subDue", { date: f(c.dueDay) }),
    sh ? t("cases.subShipped", { date: f(sh.day) }) : b ? t("cases.subSince", { date: f(b.day) }) : dec?.answer === "yes" ? t("cases.subNext") : "",
  ];
  const base: OverviewStep[] = overviewStepLabels(locale).map((label, i) => ({ label, sub: subs[i], tone: i < at ? "done" : i === at ? "now" : "todo" }));
  // The way of 30 Nov 2026 (Kevin, nextup#1046), Paper "Progress · idea · Progress page": the desk's stage says a send back or a no, the steps
  // before the yes are a stage of their own between the desk and the decision, and a yes that opened a project ends in "Project".
  if (!c.steps) return base;
  const desk = base[2];
  // Who and when stand in the raiser's box under the line (components/cases/RaiserStatus): for the raiser the stage only names it (DESIGN_RULES §9).
  if (c.status === "asked" && c.question) base[2] = { label: t("cases.overviewSentBack"), sub: mine ? "" : t("cases.subBy", { name: c.question.by, date: f(c.question.day) }), tone: "back" };
  else if (dec?.answer === "no" && dec.category !== null) base[2] = { label: t("cases.overviewNotTakenOn"), sub: mine ? "" : t("cases.subBy", { name: dec.by, date: f(dec.day) }), tone: "off" };
  const steps = currentSteps(c);
  if (steps.length > 0) {
    const waiting = steps.find((s) => s.answer === null || s.answer.answer === "no");
    const name = (s: CaseStep) => (s.kind === "approval" ? (s.amountEur !== null ? t("cases.overviewFunding") : t("cases.overviewApproval")) : s.title || t("cases.overviewCheck"));
    const stage: OverviewStep = dec !== null
      ? { label: t("cases.overviewSteps"), sub: t("cases.subStepsDone", { n: steps.length }), tone: dec.answer === "yes" ? "done" : "todo" }
      : waiting ? { label: name(waiting), sub: waiting.answer?.answer === "no" ? t("cases.subStepNo", { name: waiting.to }) : t("cases.subStepWaiting", { name: waiting.to || c.from }), tone: c.status === "asked" ? "todo" : "now" }
      : { label: t("cases.overviewSteps"), sub: t("cases.subStepsDone", { n: steps.length }), tone: "done" };
    // The desk's stage is done once the desk works the steps; the decision follows them.
    if (base[2] === desk && dec === null && c.status !== "asked") base[2] = { ...desk, tone: "done" };
    base.splice(3, 0, stage);
    if (dec === null && c.status !== "asked") base[4] = { ...base[4], tone: waiting ? "todo" : "now" };
  }
  // Five stages, as Paper has them: with a step stage, "In progress" stays out until the work began.
  if (base.length > 5 && !b && !sh && !(dec?.answer === "yes" && dec.projectId)) base.pop();
  if (dec?.answer === "yes" && dec.projectId) {
    // The yes is the last step's end, the project its own stage (Paper "KEEP · Progress · now a project"): five stages, so "Decision" gives way.
    if (base.length > 5) base.splice(base.length - 2, 1);
    base[base.length - 1] = { label: t("cases.overviewProject"), sub: sh ? t("cases.subShipped", { date: f(sh.day) }) : b ? t("cases.subStarted", { date: f(b.day) }) : startedDay !== null ? t("cases.subStarted", { date: f(startedDay) }) : t("cases.subSettingUp"), tone: "project" };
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
