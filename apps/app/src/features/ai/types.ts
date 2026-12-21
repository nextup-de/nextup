// Names of the AI choice that the database layer needs too (lib/db/ai.ts, ai-usage.ts, go-live.ts). No imports.

/** The company's Integration row that holds the AI choice (settings.ts). */
export const AI_SYSTEM = "ai";

/** What a model call is for; the gate (gate.ts) and the budget (budget.ts) count by it. */
export type AiPurpose = "assist" | "routing" | "coach" | "brain" | "agent";

/**
 * The stack's brain service, for the choice `local` (the model on this stack, Q8.4): `ok` it answers with its model
 * loaded, `none` this stack runs no brain (BRAIN_URL or BRAIN_API_KEY unset), `down` it is set but does not answer
 * or its model is not there (yet). server/brain-health.ts reads it.
 */
export type BrainState = "ok" | "none" | "down";
