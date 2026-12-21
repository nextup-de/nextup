// The agent area of the scheduler's writes: the agent's writes go here.
import type { Due } from "@/features/clock/due";
import type { WriterCtx, WriterResult } from "./shared";

export const writeAgentDue: (d: Due, ctx: WriterCtx) => WriterResult = () => null;

export const beforeAgentRun: (companyId: string, day: number) => Promise<void> = async () => {};
