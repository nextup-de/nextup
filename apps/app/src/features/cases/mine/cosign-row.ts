// An idea the viewer co-signed, as a row in My cases. Port of cosignRow in legacy/demo/js/dashboard.js.
import type { Me } from "@/features/auth/identity";
import { DEFAULT_LOCALE, translate, type Locale } from "@/i18n";
import type { ReducedIdea } from "../reducer";
import type { DayFmt } from "../rows";
import { step, withLocale, type LT, type MineRow, type Step } from "./row";

/** `raised`: the day the idea was raised; `late`: it waits for its decision for more than the promised days. */
type Waiting = { waiting: boolean; late: boolean; raised: number; promiseDays: number };

function cosignClock(t: LT, i: ReducedIdea, f: DayFmt, w: Waiting): string {
  const ap = i.approved;
  if (ap) {
    const names = i.team.filter((n) => n !== "Anonymous").join(", ");
    return t("cases.cosignApproved", { date: f(ap.day), by: ap.by }) + (i.team[0] !== "—" ? " " + t("cases.cosignTeam", { names }) : "");
  }
  if (w.waiting) {
    const owed = w.late
      ? " — " + t("cases.cosignLate", { n: i.wait - w.promiseDays })
      : ". " + t("cases.cosignOwed", { date: f(w.raised + w.promiseDays) });
    return t("cases.cosignWaiting", { n: i.wait }) + owed;
  }
  const expected = i.expected || "";
  return i.status === "Shipped" ? t("cases.cosignShipped", { text: expected }) : i.status + ". " + expected;
}

function cosignDecision(t: LT, i: ReducedIdea, f: DayFmt, w: Waiting): Step {
  const label = t("cases.statusDecided");
  if (i.approved) return step(label, f(i.approved.day), "done");
  if (!w.waiting) return step(label, "—", i.status === "Unfunded" ? "todo" : "done");
  return w.late ? step(label, t("cases.whenOverdue"), "late") : step(label, t("cases.whenDue", { date: f(w.raised + w.promiseDays) }), "now");
}

function cosignOutcome(t: LT, i: ReducedIdea): Pick<MineRow, "outcome" | "outcomeNote"> {
  const shipped = i.status === "Shipped";
  const settled = i.approved || shipped;
  const modelled = i.upside && i.upside !== "not modelled";
  return {
    outcome: i.approved ? t("cases.outcomeApproved") : shipped ? i.expected : t("cases.whenPending"),
    outcomeNote: modelled
      ? t("cases.upsideExpected", { text: i.upside }) + (settled ? "" : t("cases.upsideIfApproved"))
      : t("cases.upsideUnknown"),
  };
}

/** `me` finds the co-sign by user id; the label shown is the one the co-sign was posted under. */
export function cosignRow(i: ReducedIdea, day: number, f: DayFmt, me: Me, promiseDays: number, locale: Locale = DEFAULT_LOCALE): MineRow {
  const t = withLocale(locale);
  const cs = me.userId === null ? undefined : i.cosigners.find((x) => x.userId === me.userId);
  const since = cs ? cs.day : 0;
  const waiting = i.status === translate(DEFAULT_LOCALE, "cases.statusAwaitingDecision");
  const w: Waiting = { waiting, late: waiting && i.wait > promiseDays, raised: day - (i.wait || 0), promiseDays };
  return {
    id: i.id, kind: "idea", sortDay: since, title: i.title, status: i.status, overdue: w.late,
    canReply: false, replyTo: "",
    submitted: t("cases.cosigned", { date: f(since), handle: cs?.name ?? "" }),
    clock: cosignClock(t, i, f, w),
    steps: [
      step(t("cases.statusSent"), f(w.raised), "done"),
      step(t("cases.statusReadByHuman"), f(w.raised + 1), "done"),
      cosignDecision(t, i, f, w),
      i.status === "Shipped" ? step(t("cases.statusShipped"), t("cases.whenLive"), "done") : step(t("cases.statusShipped"), "—", "todo"),
    ],
    reply: i.teamNote, replyBy: t("cases.proposerSuffix", { lead: i.team[0] === "—" ? t("cases.proposer") : i.team[0] }),
    ...cosignOutcome(t, i),
    project: null,
  };
}
