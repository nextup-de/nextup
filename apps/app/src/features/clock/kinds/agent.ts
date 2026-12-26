// The agent area of the clock: its kinds. What falls due is worked out in features/due/kinds/agent.ts.

export const AGENT_DUE_KINDS = [] as const;
export type AgentDueKind = (typeof AGENT_DUE_KINDS)[number];
