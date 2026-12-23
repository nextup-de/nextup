// The desk's answer and what can follow it: decided, a second look, reopened, taken back.
import { NO_CATEGORIES, noCategoryLabel, type NoCategory } from "../no";
import { otherLead, quote, reason, type Sentence } from "./say";

const isNewCategory = (c: unknown): c is NoCategory => (NO_CATEGORIES as readonly unknown[]).includes(c);

/** The project a yes opened, and its lead when that is someone else. */
const openedProject: Sentence = (x) => {
  if (!x.p.projectId) return "";
  const lead = otherLead(x);
  return " " + x.t("dashboard.evOpenedProject") + (lead ? " " + x.t("dashboard.evLedBy", { lead }) : "");
};

const decided: Sentence = (x) => {
  const { p, t, actor } = x;
  // A reasoned no names its category before its reason; an old no has none and reads as before.
  const no = p.answer === "no" && isNewCategory(p.category) ? t(noCategoryLabel(p.category)) : null;
  const because = no && p.reason ? `${no}: ${p.reason}` : no ?? p.reason;
  const answer = t(p.answer === "no" ? "common.no" : "common.yes").toLowerCase();
  return t("dashboard.evDecided", { actor, answer }) + reason(t, because) + quote(t, p.note) + openedProject(x);
};

const reopened: Sentence = ({ p, t, actor }) => {
  if (p.why === "resent") return t("dashboard.evReopenedResent", { actor });
  if (p.why === "revisit") return t("dashboard.evReopenedRevisit");
  return t(p.why === "stopped" ? "dashboard.evReopenedStopped" : "dashboard.evReopened");
};

export const DECISION_SENTENCES: [string, Sentence][] = [
  ["case.decided", decided],
  ["case.override", ({ t, actor }) => t("dashboard.evOverride", { actor })],
  // The reasoned no's second look and the way back to a desk.
  ["case.appealed", ({ p, t, actor }) => (p.text ? t("dashboard.evAppealedText", { actor, text: p.text }) : t("dashboard.evAppealed", { actor }))],
  ["case.appeal.decided", ({ p, t, actor }) => t(p.uphold ? "dashboard.evAppealKept" : "dashboard.evAppealReopened", { actor }) + reason(t, p.reason)],
  ["case.reopened", reopened],
  ["case.withdrawn", ({ p, t, actor }) => (p.note ? t("dashboard.evWithdrawnWhy", { actor, why: p.note }) : t("dashboard.evWithdrawn", { actor }))],
];
