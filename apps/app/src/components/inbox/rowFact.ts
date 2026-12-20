// The one fact an inbox row shows (DESIGN_RULES §9): why it is back on the list, else who raised what is to decide
// here, else what is asked.
import type { InboxItem, InboxKind } from "@/features/inbox";
import type { projectDesk } from "@/features/inbox/sources/projects";
import { openIdOf as openId, opensInPlace } from "@/features/inbox/walk";
import { moveLabel } from "@/features/projects/views";
import type { ReducedCase } from "@/features/cases/reducer";
import type { MessageKey } from "@/i18n";
import type { useLocale, useT } from "@/i18n/client";

/** Every kind says what it asks for; a project move is named by its move on the row itself (kindText). */
const KIND: Record<Exclude<InboxKind, "case">, MessageKey> = {
  idea: "inbox.kindIdea", view: "inbox.kindView", question: "inbox.kindQuestion", confirm: "inbox.kindConfirm",
  reward: "inbox.kindReward", move: "inbox.kindMove", lead: "inbox.kindLead", invitation: "inbox.kindInvitation", approval: "inbox.kindApproval",
  stalled: "inbox.kindStalled", vacant: "inbox.kindVacant", update: "inbox.kindUpdate", appeal: "inbox.kindAppeal",
  help: "inbox.kindHelp", baseline: "inbox.kindBaseline", suggestion: "inbox.kindSuggestion", comment: "inbox.kindComment", step: "inbox.answerStep",
};
/** Why a case is back on the list (plan NOR, D26). */
const CAUSE: Record<NonNullable<InboxItem["cause"]>, MessageKey> = {
  reopened: "caseNo.cameBack", passed: "caseNo.passedToYou", back: "inbox.causeBack", up: "inbox.causeUp", moved: "caseNo.movedToYou",
};

type Facts = {
  t: ReturnType<typeof useT>;
  locale: ReturnType<typeof useLocale>;
  desk: ReturnType<typeof projectDesk>;
  /** Who proposed each idea to decide, by its id ("C. Ilg"). */
  ideaBy: Map<string, string>;
  cases: readonly ReducedCase[];
};

export function rowFact({ t, locale, desk, ideaBy, cases }: Facts) {
  // Why a case is back on the list: its plain cause, a pass who passed it (plan REM, I1). The pass's reason is in the open item.
  const causeText = (cause: NonNullable<InboxItem["cause"]>, i: InboxItem): string =>
    cause === "passed" && i.fromRole ? t("inbox.passedByNoWhy", { role: i.fromRole }) : t(CAUSE[cause]);
  // What is asked, for a row that is not decided here: a comment row how many are new, a project move which move it is ("Take
  // the baseline"), a result to confirm what is asked and why it is on this desk, as the project desk words it (decision Q6.15),
  // every other row its kind.
  const moveOf = (i: InboxItem) => desk.find((x) => x.project.id === i.projectId && (i.kind === "confirm" ? x.move === "confirm" : i.kind === "move" && (x.why === "lead" || x.why === "escalated")));
  const askedText = (i: InboxItem): string => {
    if (i.kind === "comment") return t(i.count === 1 ? "inbox.commentOne" : "inbox.commentMany", { n: i.count ?? 0 });
    const d = moveOf(i);
    if (d && i.kind === "confirm") return `${moveLabel(d.move, locale)} · ${t(d.why === "confirmUp" ? "projects.deskConfirmLate" : "projects.deskSecondPerson")}`;
    return d ? moveLabel(d.move, locale) : i.kind === "case" ? "" : t(KIND[i.kind]);
  };
  const whoOf = (i: InboxItem) => { const id = openId(i); return ideaBy.get(id) ?? cases.find((c) => c.id === id)?.from ?? ""; };
  // One fact per row (DESIGN_RULES §9): why it is back on the list, else who raised what is to decide here, else what is asked.
  return (i: InboxItem): string => {
    if (i.cause) return causeText(i.cause, i);
    const who = i.ask === "decide" && opensInPlace(i) ? whoOf(i) : "";
    return who || askedText(i);
  };
}
