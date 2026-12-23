// The decision part of a case's brief: the buttons, what the AI suggests and why, the next step and by when. The lead who
// decides gets a suggestion; the raiser, and anyone who only follows the case, reads where it stands.
import type { Action } from "./brief";
import type { CaseReading } from "./case-facts";

/** The key of the action the AI suggests; "" for none. */
type Suggestion = "" | "yes" | "hand" | "ask";
export type Advice = { actions: Action[]; rec: Suggestion; recText: string; next: string | null; by: string | null };

function deskActions({ f, t }: CaseReading): Action[] {
  return [
    { key: "yes", label: t("brief.actionYes"), live: true },
    { key: "no", label: t("brief.actionNo"), live: true },
    { key: "hand", label: t("brief.actionHand", { name: f.passTo }), live: true },
    { key: "ask", label: t("brief.actionAsk"), live: true },
  ];
}

/** Pass it on when the map names someone else; decide when the worth is stated; else ask for it. */
function deskSuggestion({ c, ownerIsMe }: CaseReading): Suggestion {
  if (c.route && !ownerIsMe) return "hand";
  return c.upside ? "yes" : "ask";
}

/** Why the desk should do that, and the step in words. */
function deskReason({ c, f, t }: CaseReading, rec: Suggestion): Pick<Advice, "recText" | "next"> {
  if (rec === "hand" && c.route) {
    return { recText: t("brief.recHand", { owner: c.route.owner.name, type: c.route.type }), next: t("brief.nextHand", { name: f.passTo }) };
  }
  if (rec === "yes") return { recText: t("brief.recYes"), next: t("brief.nextYes", { from: c.from }) };
  return { recText: t("brief.recAsk", { from: c.from }), next: t("brief.nextAsk", { from: c.from }) };
}

function deskAdvice(r: CaseReading): Advice {
  const { c, f, t, daysLeft } = r;
  if (!c.open) return { actions: [], rec: "", recText: c.status === "asked" ? t("brief.recWaiting") : t("brief.recNothing"), next: null, by: null };
  const rec = deskSuggestion(r);
  const by = daysLeft >= 0
    ? t("brief.byDeskDue", { count: daysLeft, days: f.promiseDays })
    : t("brief.byDeskPast", { n: -daysLeft, days: f.promiseDays });
  return { actions: deskActions(r), rec, ...deskReason(r, rec), by };
}

/** The answer the case got, with its reason when one was given. */
function answeredText({ t }: CaseReading, { answer, by, reason }: NonNullable<CaseReading["c"]["decided"]>): string {
  const word = answer === "yes" ? t("brief.answerYes") : t("brief.answerNo");
  return reason ? t("brief.recAnsweredReason", { by, answer: word, reason }) : t("brief.recAnswered", { by, answer: word });
}

/** `isRaiser`: the raiser side is also read by a lead following their people's cases, who has nothing to do on it. */
function raiserStanding(r: CaseReading, isRaiser: boolean): Pick<Advice, "recText" | "next"> {
  const { c, t } = r;
  const holder = c.escalated?.to ?? c.assignee;
  const addWorth = isRaiser && c.open && !c.upside ? t("brief.nextAddWorth") : null;
  if (c.status === "asked" && c.question) {
    const { by } = c.question;
    return isRaiser
      ? { recText: t("brief.recAskedYou", { by }), next: t("brief.nextAnswer", { by }) }
      : { recText: t("brief.recAskedOther", { by, from: c.from }), next: null };
  }
  if (c.decided) return { recText: answeredText(r, c.decided), next: addWorth };
  return { recText: c.upside ? t("brief.recWithHolder", { holder }) : t("brief.recNoWorth", { holder }), next: addWorth };
}

function raiserAdvice(r: CaseReading): Advice {
  const { c, f, t, daysLeft } = r;
  const isRaiser = f.viewer.userId !== null && f.viewer.userId === c.fromUserId;
  const due = daysLeft >= 0 ? t("brief.byRaiserDue", { count: daysLeft }) : t("brief.byRaiserPast", { n: -daysLeft, days: f.promiseDays });
  return { actions: [], rec: "", ...raiserStanding(r, isRaiser), by: c.open ? due : null };
}

export const adviceFor = (r: CaseReading): Advice => (r.f.side === "raiser" ? raiserAdvice(r) : deskAdvice(r));
