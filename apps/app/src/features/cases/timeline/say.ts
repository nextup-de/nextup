// What every sentence of the timeline is built with: the event, its actor's name, the words and what the case page looks up for it,
// and the tails a sentence can carry (a reason, a note, why it was handed on).
import type { ApprovalStepInput } from "@/features/approvals/types";
import type { T } from "@/i18n";
import type { ActorLabels } from "../actor-label";
import type { CaseEvent } from "../events";

export type TimelineFacts = {
  /** The company's pseudonyms for actors, as actorLabel reads them. */
  labels?: ActorLabels;
  /** Another case as the viewer may see it: its title only when they may open it. */
  other: (id: string | undefined) => { title: string | null } | null;
  /** Whole euros in the reader's layout. */
  money: (eur: number) => string;
  /** An approval step's name: its role's title or its council's name; "" when the company has neither. */
  approver: (step: ApprovalStepInput) => string;
  /** The name of the step an approval answer concerns, by its run and step id; "" when the case no longer knows it. */
  answeredStep: (runId: string | undefined, stepId: string | undefined) => string;
};

/** One event about to be told: `p` is its payload, `actor` its actor's name as the viewer reads it. */
export type Telling = { e: CaseEvent; p: CaseEvent["payload"]; actor: string; t: T; facts: TimelineFacts };
export type Sentence = (x: Telling) => string;

export const reason = (t: T, text: string | undefined) => (text ? " " + t("dashboard.evReasonSuffix", { reason: text }) : "");
export const quote = (t: T, text: string | undefined) => (text ? t("dashboard.evNoteSuffix", { note: text }) : "");
export const why = (t: T, text: string | undefined) => (text ? " " + t("dashboard.evHandedWhy", { why: text }) : "");
export const paren = (t: T, text: string | undefined) => (text ? " " + t("dashboard.evParen", { note: text }) : "");

/** The lead is named when it is someone else than the one who said yes; by user id, never by label. */
export function otherLead({ e, p }: Telling): string | null {
  const isActor = p.leadUserId && p.leadUserId === e.actorUserId;
  return p.lead && !isActor ? p.lead : null;
}
