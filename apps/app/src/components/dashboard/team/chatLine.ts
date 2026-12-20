import type { T } from "@/i18n";
import type { ThreadEntry } from "@/features/cases/thread";

// One line for a thread entry - also the switcher's preview. `me`: the viewer, named "You" in a line about what they did.
export function lineOf(t: T, e: ThreadEntry, me: string | null = null): string {
  const who = me !== null && e.byUserId === me ? t("team.dashYou") : e.by;
  if (e.t === "revised") return t("team.chatsRevised", { by: who, v: e.version });
  if (e.t === "step") {
    const title = e.title || (e.approval === "funding" ? t("cases.overviewFunding") : e.approval === "approval" ? t("cases.overviewApproval") : "");
    return title ? t("team.chatsStepAdded", { by: who, title, to: e.to }) : t("team.chatsStepAddedTo", { by: who, to: e.to });
  }
  if (e.t === "decided") return e.note || (e.answer === "yes" ? t("team.chatsYes") : t("team.chatsNo") + (e.reason ? " " + t("team.chatsReason", { reason: e.reason }) : ""));
  if (e.t === "handed") return e.auto ? t("team.chatsMissed", { by: e.by, to: e.to }) : e.why ? t("team.chatsHandedWhy", { by: e.by, to: e.to, why: e.why }) : t("team.chatsHanded", { by: e.by, to: e.to });
  return e.text;
}
