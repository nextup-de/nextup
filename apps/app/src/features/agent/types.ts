// The shapes of the project agent: what it suggests, and the state reduced from its
// events (features/agent/reduce.ts). The words of a suggestion are never in an event: they live in AgentText and are
// read through the rights of the project, so no event, suggestion or text id grants access by itself.
import type { AgentAreaPayload, AgentRunOutcome } from "@/features/cases/events/agent";

/** What a suggestion is for: a step that stands still (unblock), the weekly update (report), the planning draft (plan). */
export type AgentSuggestionKind = NonNullable<AgentAreaPayload["suggestionKind"]>;

/** open: waits for a person. accepted / dismissed: a person answered. expired: nobody did within SUGGESTION_EXPIRE_DAYS. */
type AgentSuggestionStatus = "open" | "accepted" | "dismissed" | "expired";

/** The turns that finished a project's input: the run may move the project's watermark to their `inputMark`. */
export const FINISHED_OUTCOMES: readonly AgentRunOutcome[] = ["suggested", "none"];

export type AgentSuggestion = {
  /** The id of the agent.suggested event: one occurrence, never reused, whatever the kind, step or day. */
  id: string;
  projectId: string;
  kind: AgentSuggestionKind;
  day: number;
  /** The id of the AgentText row with the words. A reference, not a right to read them. */
  textId: string;
  /** The riding fact it was made on (quiet, stalled, late or blocked), when there was one. */
  ridesOn: string | null;
  /** unblock: the step it is about. */
  stepId: string | null;
  /** report: the check-in week it is for. */
  week: number | null;
  /** The step or event ids it cites, at most 10. */
  refs: string[];
  status: AgentSuggestionStatus;
  answeredDay: number | null;
  answeredByUserId: string | null;
  /** accepted: the person changed the words before sending. */
  edited: boolean;
  /** dismissed: why, at most DISMISS_WHY_MAX characters; `expired` for the system's own expiry. */
  why: string | null;
  /** What it is about, as the repeat rule keys it: the step (unblock), the week (report), the project (plan). */
  subjectKey: string | null;
  /** The project's input mark the run made it on (AgentProjectRun.inputMark). */
  inputMark: string | null;
  /** accepted Report or Plan: the id of the follow-up event the acceptance wrote, so a retried accept completes it and never writes twice. */
  followUpId: string | null;
};

export type AgentProject = {
  projectId: string;
  /** On when the last agent.switched says so; with none, when the template the project was set up from presets it. */
  on: boolean;
  /** `on` comes from the template's preset, not from a switch. */
  preset: boolean;
  suggestions: AgentSuggestion[];
  /** The latest finished turn of a daily run on this project: the watermark the next run compares with. Null before the first. */
  lastRun: { runDay: number; inputMark: string; outcome: AgentRunOutcome } | null;
};

/** A planning draft someone asked for on a case (agent.planned). */
type AgentPlanRef = { id: string; caseId: string; day: number; textId: string; byUserId: string | null };

export type AgentState = {
  projects: Record<string, AgentProject>;
  /** The planning drafts per case, oldest first. */
  plans: Record<string, AgentPlanRef[]>;
  lastRunDay: number | null;
};

/** The words of an Unblock or a Report suggestion, as AgentText holds them. */
export type SuggestionText = {
  title: string;
  why: string;
  /** The nudge to the step's owner, or the weekly update's draft. */
  draft: string;
  /** Unblock: the step the agent proposes to add; the person decides whether it is. */
  step: { title: string; role: string; dueInDays: number } | null;
};

/** The planning draft, as the app reads it (the brain's reply is snake_case, see contract.ts `planDraftOf`). */
export type PlanDraft = {
  /** The key of the template it fits, or null. */
  template: string | null;
  templateWhy: string;
  steps: { title: string; role: string }[];
  teamRoles: string[];
  metric: { name: string; unit: string; better: "up" | "down"; target: number | null } | null;
  effort: { minDays: number; maxDays: number };
  risks: string[];
  approvals: string[];
};
