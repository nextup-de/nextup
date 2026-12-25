// People talking about a case: the discussion and its check-ins, a question to the raiser, comments.
import { why, type Sentence } from "./say";

const discussion: Sentence = ({ p, t, actor }) => {
  const invited = p.invited?.length ? " " + t("dashboard.evWith", { names: p.invited.join(", ") }) : "";
  const missing = p.missing ? " " + t("dashboard.evMissing", { missing: p.missing }) : "";
  return t("dashboard.evDiscussion", { actor }) + invited + missing;
};

const checkin: Sentence = ({ p, t, actor }) => {
  const next = p.next === "decide" ? t("dashboard.evReadyToDecide") : t("dashboard.evAnotherRound");
  const open = p.open?.length ? " " + t("dashboard.evOpenList", { list: p.open.join(", ") }) : "";
  return t("dashboard.evCheckin", { actor, next }) + open;
};

export const TALK_SENTENCES: [string, Sentence][] = [
  ["case.discussion", discussion],
  ["case.invited", ({ p, t, actor }) => t("dashboard.evInvited", { actor, names: (p.invited ?? []).join(", ") })],
  ["case.invite.declined", ({ p, t, actor }) => t("dashboard.evInviteDeclined", { actor }) + why(t, p.why)],
  ["case.checkin", checkin],
  ["case.asked", ({ p, t, actor }) => t("dashboard.evAsked", { actor, text: p.text || t("dashboard.evOneQuestion") })],
  ["case.answered", ({ p, t, actor }) => t("dashboard.evAnswered", { actor, text: p.text ?? "" })],
  ["case.unanswered", ({ t }) => t("dashboard.evUnanswered")],
  ["case.commented", ({ p, t, actor }) => t(p.rescore ? "dashboard.evCommentedNew" : "dashboard.evCommented", { actor, text: p.text ?? "" })],
];
