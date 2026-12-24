// A case's cycle: a reopened case falls due again, so its facts and keys are counted per cycle.
import type { State } from "@/features/cases/reducer";
import { cycleEvents } from "@/features/cases/no";
import type { Due } from "@/features/clock/due";

export type ReducedCase = State["cases"][number];

/** How often the case was reopened. Cycle 0 is the case as it was before the reasoned no, with today's keys. */
export const cycleOf = (c: Pick<ReducedCase, "reopens">): number => c.reopens.length;

/** A per-case key gets the cycle appended from cycle 1 on, so a reopened case's facts are new ones and cycle 0 keeps today's keys. */
export const cycleKey = (key: string, c: Pick<ReducedCase, "reopens">): string => (cycleOf(c) === 0 ? key : `${key}:${cycleOf(c)}`);

/**
 * Has this cycle's fact been written: a clock.due of that kind, day and check (none = a fact without a check) after the case's
 * latest reopen, by event order, so a fact of an earlier cycle never stands for this one, also on the day of the reopen.
 * Replaces due.ts hasFact for the case area.
 */
export function hasCycleFact(c: Pick<ReducedCase, "history" | "reopenSeq">, kind: Due["kind"], dueDay: number, check?: number): boolean {
  return cycleEvents(c).some((e) =>
    e.type === "clock.due" && e.payload.kind === kind && e.payload.dueDay === dueDay && e.payload.check === check);
}
