// The track of My cases: the stages of a case's journey (features/cases/journey) in words.
import { DEFAULT_LOCALE, type Locale, type MessageKey } from "@/i18n";
import type { JourneyStage } from "../journey";
import { noCategoryLabel } from "../no";
import type { DayFmt } from "../rows";
import { step, withLocale, type LT, type Step } from "./row";

export type JourneyNames = { roleTitle: (roleId: string | null) => string; caseTitle?: (id: string) => string | null };

const STAGE_LABEL: Record<Exclude<JourneyStage["id"], "review" | "approval">, MessageKey> = {
  raised: "caseSee.stageRaised", desk: "caseSee.stageDesk", discussion: "caseSee.stageDiscussion", decision: "caseSee.stageDecision",
  project: "caseSee.stageProject",
};
const PROJECT_LABEL: Record<Extract<NonNullable<JourneyStage["outcome"]>, { kind: "project" }>["status"], MessageKey> = {
  settingUp: "caseSee.projectSettingUp", started: "caseSee.projectStarted", done: "caseSee.projectDone", measured: "caseSee.projectMeasured",
  recognised: "caseSee.projectRecognised", stopped: "caseSee.projectStopped",
};

type Outcome = NonNullable<JourneyStage["outcome"]>;

/** The stage's name and its role. The review and the approvals name their role in the words themselves: 'With {role}', 'Approval: {role}'. */
function stageLabel(t: LT, s: JourneyStage, role: string): string {
  if (s.id === "review") return role ? t("approvals.reviewStage", { role }) : t("approvals.reviewStage", { role: "" }).trim();
  if (s.id === "approval") return role ? t("approvals.stepRole", { role }) : t("approvals.waitsForApproval");
  return role ? `${t(STAGE_LABEL[s.id])} · ${role}` : t(STAGE_LABEL[s.id]);
}

/** What the stage came to, in words that carry a day when the outcome has one. */
function outcomeWhen(t: LT, s: JourneyStage, o: Outcome, f: DayFmt, names: JourneyNames): string {
  const on = (words: string) => `${words} · ${f(s.day ?? 0)}`;
  switch (o.kind) {
    case "cameBack": return t("caseSee.outcomeCameBack", { date: f(o.day) });
    case "forwarded": return s.day !== null ? f(s.day) : "—";
    case "sentBack": return t("approvals.stepBack");
    case "reviewEnded": return "—";
    case "provisional": return on(t("approvals.yesIfApproved"));
    case "approved": return on(t("approvals.stepYes"));
    case "refused": return on(t("approvals.stepNo"));
    case "yes": return on(t("caseSee.outcomeYes"));
    case "no": return on(t("caseSee.outcomeNo", { category: t(noCategoryLabel(o.category)) }));
    case "withdrawn": return on(t("caseSee.outcomeWithdrawn"));
    case "merged": return on(t("caseSee.outcomeMerged", { title: names.caseTitle?.(o.into) ?? o.into }));
    case "project": return `${t(PROJECT_LABEL[o.status])}${s.day !== null ? " · " + f(s.day) : ""}`;
  }
}

/** A decision that waits for a discussion: "expected by", as long as the discussion runs or has just ended with the decision open. */
function awaitedDecision(t: LT, s: JourneyStage, talk: JourneyStage | undefined, f: DayFmt): string | null {
  if (s.id !== "decision" || s.state === "done" || s.dueDay === null || !talk) return null;
  const running = talk.state === "now" || talk.state === "late" || (talk.state === "done" && s.state === "now");
  return running ? t(talk.state === "late" ? "caseSee.decisionExpectedLate" : "caseSee.decisionExpected", { date: f(s.dueDay) }) : null;
}

/** When a stage without an outcome was or is due. */
function plainWhen(t: LT, s: JourneyStage, f: DayFmt): string {
  if (s.id === "approval" && s.dueDay !== null) return t("approvals.stepDue", { date: f(s.dueDay) });
  if (s.id === "raised") return f(s.day ?? 0);
  if (s.id === "discussion" && s.day !== null && s.state !== "done") return t("cases.whenSince", { date: f(s.day) });
  if (s.state === "done") return s.day !== null ? f(s.day) : "—";
  if (s.state === "late") return t("cases.whenOverdue");
  return s.dueDay !== null ? t("cases.whenDue", { date: f(s.dueDay) }) : "—";
}

/**
 * The track of My cases for one case: one step per stage of the journey - raised, the desk with its role, the discussion, the decision with
 * its outcome or the day it is expected, the project with its status. A stage that does not apply reads "Not needed"; the words come from
 * the catalog.
 */
export function journeySteps(stages: readonly JourneyStage[], f: DayFmt, names: JourneyNames, locale: Locale = DEFAULT_LOCALE): Step[] {
  const t = withLocale(locale);
  const talk = stages.find((x) => x.id === "discussion");
  return stages.map((s): Step => {
    const label = stageLabel(t, s, s.roleId !== null ? names.roleTitle(s.roleId) : "");
    if (s.state === "skipped") return step(label, t("caseSee.outcomeNotNeeded"), "todo");
    const when = s.outcome ? outcomeWhen(t, s, s.outcome, f, names) : awaitedDecision(t, s, talk, f) ?? plainWhen(t, s, f);
    return step(label, when, s.state);
  });
}
