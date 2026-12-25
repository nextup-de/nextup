// The shapes and small parts every row of My cases is built from.
import type { LoopRules } from "@/features/loop/rules";
import type { ReducedProject } from "@/features/projects/types";
import { createT, type Locale, type T } from "@/i18n";
import type { ReducedIdea } from "../reducer";

export type LT = T & { locale: Locale };
/** The translator of a locale that also remembers which locale it speaks. */
export const withLocale = (locale: Locale): LT => Object.assign(createT(locale), { locale });

export type StepTone = "done" | "now" | "late" | "todo";
export type Step = { label: string; when: string; tone: StepTone };
export const step = (label: string, when: string, tone: StepTone): Step => ({ label, when, tone });

export type MineStatus =
  | "Shipped" | "Building" | "Approved" | "Declined" | "Question for you" | "Sent" | "Merged" | LifeStatus | ReducedIdea["status"];
// The second half of the loop (docs/plans/2026-10-15_idea-to-project.md): a discussion before the
// decision, and the project a yes opens - planned, worked on, done, measured, recognised (or stopped).
export type LifeStatus = "In discussion" | "Planning" | "In progress" | "Done" | "Measured" | "Recognised" | "Stopped" | "Withdrawn";

export type MineRow = {
  id: string; kind: "case" | "idea"; sortDay: number; title: string; status: MineStatus; overdue: boolean;
  canReply: boolean; replyTo: string; submitted: string; clock: string; steps: Step[];
  reply: string; replyBy: string; outcome: string; outcomeNote: string;
  /** The project a yes opened, when the case became one. */
  project: { id: string; label: string; title: string } | null;
};

// What mineRow needs to follow a case past the decision: the company's rules and the project, if any.
export type MineLoop = { rules: Pick<LoopRules, "discussMaxRounds"> & Partial<Pick<LoopRules, "appealDays">>; project: ReducedProject | null };
