// "My cases" rows: facts in, sentences out. Port of mineRow in legacy/demo/js/dashboard.js.
// Nothing here is stored - every string is rebuilt from the reduced case at render time.
import { LOOP_DEFAULTS } from "@/features/loop/rules";
import { DEFAULT_LOCALE, type Locale, type MessageKey } from "@/i18n";
import { days } from "@/i18n/format";
import type { ReducedCase } from "../reducer";
import type { DayFmt } from "../rows";
import { answeredClock, decidedReply, deskReply, deskReplyBy, waitingClock } from "./answers";
import { lifeRow } from "./life-row";
import { openDecisionStep } from "./life-steps";
import { step, withLocale, type LT, type MineLoop, type MineRow, type MineStatus, type Step } from "./row";

/** An idea the raiser took back: the steps up to that day, then "Withdrawn". */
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

/**
 * A case closed as a duplicate of another: the steps up to the merge day, then "Merged". The target's title is the caller's to name.
 */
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

function builtStatus(c: ReducedCase): MessageKey {
  if (c.shipped) return "cases.statusShipped";
  if (c.building) return "cases.statusBuilding";
  if (c.decided) return c.decided.answer === "yes" ? "cases.statusApproved" : "cases.statusDeclined";
  return c.status === "asked" ? "cases.statusQuestionForYou" : "cases.statusSent";
}

function shippedStep(t: LT, c: ReducedCase, f: DayFmt): Step {
  const label = t("cases.statusShipped");
  if (c.shipped) return step(label, f(c.shipped.day), "done");
  return c.building ? step(label, t("cases.whenDue", { date: f(c.building.day + c.building.days) }), "now") : step(label, "—", "todo");
}

const builtSteps = (t: LT, c: ReducedCase, f: DayFmt): Step[] => [
  step(t("cases.statusSent"), f(c.raisedDay), "done"),
  c.read !== null ? step(t("cases.statusReadByHuman"), f(c.read), "done") : step(t("cases.statusReadByHuman"), t("cases.whenPending"), "now"),
  c.decided ? step(t("cases.statusDecided"), f(c.decided.day), "done") : openDecisionStep(t, c, f),
  shippedStep(t, c, f),
];

function builtClock(t: LT, c: ReducedCase, day: number, f: DayFmt, promiseDays: number): string {
  const total = days(t.locale, c.clock);
  if (c.shipped) return t("cases.clockShipped", { days: total, date: f(c.shipped.day) });
  const b = c.building;
  if (b) return t("cases.clockBuilding", { days: total, date: f(b.day), day: Math.min(b.days, day - b.day), total: b.days });
  return c.decided ? answeredClock(t, c, c.decided) : waitingClock(t, c, f, promiseDays);
}

/** Who answers when the desk does not: the route's deputy, or its owner when the case sits with someone else. */
function deputyOf(t: LT, c: ReducedCase): string {
  if (!c.route) return t("cases.deputyFallback");
  return c.assigneeRoleId !== null && c.assigneeRoleId === c.route.ownerRoleId ? c.route.deputy : c.route.owner.name;
}

/** What came of it, or when that shows. */
function builtOutcome(t: LT, c: ReducedCase, outcomeDays: number): Pick<MineRow, "outcome" | "outcomeNote"> {
  if (c.shipped) return { outcome: c.shipped.outcome, outcomeNote: c.shipped.outcomeNote };
  const b = c.building;
  return {
    outcome: b && b.expected ? t("cases.outcomeExpected", { text: b.expected }) : t("cases.whenPending"),
    outcomeNote: t(b ? "cases.outcomeNoteBuild" : "cases.outcomeNoteLater", { days: outcomeDays }),
  };
}

/** One case, seen by the person who raised it. */
export function mineRow(
  c: ReducedCase, day: number, f: DayFmt, promiseDays: number, outcomeDays: number, loop?: MineLoop, locale: Locale = DEFAULT_LOCALE,
): MineRow {
  const t = withLocale(locale);
  if (c.withdrawn) return withdrawnRow(c, f, t);
  if (c.merged) return mergedRow(c, f, t);
  // The whole life, once the loop is on - except old seed cases that went straight to a build.
  if (loop && !c.building && !c.shipped) return lifeRow(c, day, f, promiseDays, loop, t);
  const dec = c.decided;
  const appealDays = loop?.rules.appealDays ?? LOOP_DEFAULTS.appealDays;
  return {
    id: c.id, kind: "case", sortDay: c.raisedDay, title: c.title, status: t(builtStatus(c)) as MineStatus, overdue: c.overdue,
    canReply: c.status === "asked", replyTo: c.question ? c.question.by : "",
    submitted: t("cases.submitted", { date: f(c.raisedDay), from: c.from }),
    clock: builtClock(t, c, day, f, promiseDays), steps: builtSteps(t, c, f),
    reply: dec ? decidedReply(t, c, dec, f, day, appealDays) : deskReply(t, c, f) ?? t("cases.replyNone", { who: c.assignee, deputy: deputyOf(t, c) }),
    replyBy: dec ? dec.by + " · " + f(dec.day) : deskReplyBy(t, c, f, promiseDays),
    ...builtOutcome(t, c, outcomeDays),
    project: null,
  };
}
