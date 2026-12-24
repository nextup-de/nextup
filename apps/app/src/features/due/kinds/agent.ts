// The agent area of the clock: the agent work adds its loops here and its kinds in features/clock/kinds/agent.ts.
import type { State } from "@/features/cases/reducer";
import type { Due, SeatAbove } from "@/features/clock/due";

export const agentAfterFacts: (d: Due) => boolean = () => false;

export const agentDues: (state: State, today: number, above: SeatAbove) => Due[] = () => [];
