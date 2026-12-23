// What the raiser of a case reads about the answer, whichever row shows it: who owes what (the clock line), the reply and who gave it.
import { days } from "@/i18n/format";
import { decidedWhileAsked, noBlockOf } from "../raiser-view";
import type { Decision, ReducedCase } from "../reducer";
import type { DayFmt } from "../rows";
import type { LT } from "./row";

/** Who owes what while nobody has decided. */
export function waitingClock(t: LT, c: ReducedCase, f: DayFmt, promiseDays: number): string {
  if (c.status === "asked" && c.question) return t("cases.clockAsked", { by: c.question.by, date: f(c.question.day) });
  if (c.overdue) {
    const overdue = t("cases.clockOverdue", { clock: c.clock, late: days(t.locale, c.clock - promiseDays) });
    return c.escalated ? overdue + " " + t("cases.clockMoved", { to: c.escalated.to }) : overdue;
  }
  if (c.read !== null) return t("cases.clockRead", { who: c.assignee, date: f(c.read), due: f(c.dueDay) });
  return t("cases.clockSentTo", { who: c.assignee, due: f(c.dueDay) });
}

export function answeredClock(t: LT, c: ReducedCase, dec: Decision): string {
  const params = { answer: t(dec.answer === "yes" ? "cases.answerYes" : "cases.answerNo"), days: days(t.locale, c.clock), reason: dec.reason ?? "" };
  return t(dec.reason ? "cases.clockAnsweredWhy" : "cases.clockAnswered", params);
}

/**
 * The reply of a decision, one line per fact: "Decided before your answer" when the desk did not wait for it; a yes in the desk's own
 * words; a no as its category and reason, what would make it a yes, the day it comes back and where the second look stands
 * (features/cases/raiser-view).
 */
export function decidedReply(t: LT, c: ReducedCase, dec: Decision, f: DayFmt, day: number, appealDays: number): string {
  const lines: string[] = decidedWhileAsked(c) ? [t("caseSee.decidedBeforeAnswer")] : [];
  if (dec.answer === "yes") return [...lines, dec.note || t("cases.replyYes")].join("\n");
  const nb = noBlockOf(c, day, appealDays);
  if (nb === null) return [...lines, dec.reason ? t("cases.replyNoWhy", { reason: dec.reason }) : t("cases.replyNo")].join("\n");
  lines.push(`${t(nb.categoryLabel)}${nb.reason.trim() ? ": " + nb.reason.trim() : ""}`);
  if (nb.changeIf.trim()) lines.push(`${t("caseNo.changeIfLabel")}: ${nb.changeIf.trim()}`);
  if (nb.revisitDay !== null) lines.push(t("caseSee.revisitOn", { date: f(nb.revisitDay) }));
  const sl = nb.secondLook;
  if (sl.state === "asked" && sl.askedDay !== null) lines.push(t("caseSee.secondLookAsked", { date: f(sl.askedDay) }));
  else if (sl.answer !== null) {
    lines.push(sl.answer.uphold ? t("caseSee.secondLookKept", { reason: sl.answer.reason }) : t("caseSee.secondLookReopened"));
  }
  return lines.join("\n");
}

/** What the desk has said to an undecided case: its question, the raiser's answer to it, or that it handed the case on; null when nothing yet. */
export function deskReply(t: LT, c: ReducedCase, f: DayFmt): string | null {
  const q = c.question;
  if (c.status === "asked" && q) return t("cases.quoted", { text: q.text || t("cases.replyQuestionDefault") });
  if (q && q.answer) return t("cases.replyAnswered", { question: q.text || t("cases.replyQuestionShort"), answer: q.answer.text });
  if (q && q.unanswered !== null) return t("cases.replyUnanswered", { question: q.text || t("cases.replyQuestionShort") });
  const last = c.handed[c.handed.length - 1];
  if (!last) return null;
  return last.why === "vacant"
    ? t("cases.replyHandedVacant", { to: c.assignee, date: f(last.day) })
    : t("cases.replyHanded", { from: last.from, to: c.assignee, date: f(last.day) });
}

/** Whose words deskReply shows and since when; without a question it is the promise's clock. */
export function deskReplyBy(t: LT, c: ReducedCase, f: DayFmt, promiseDays: number): string {
  const q = c.question;
  if (c.status === "asked" && q) return q.by + " · " + f(q.day);
  if (q && q.answer) return t("cases.replyByAnswered", { by: q.by, date: f(q.day), answerDate: f(q.answer.day) });
  return t("cases.replyByClock", { days: promiseDays, date: f(c.raisedDay) });
}
