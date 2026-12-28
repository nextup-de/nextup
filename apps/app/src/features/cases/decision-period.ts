// The decision log's period filter: which working day (a demo company: simulated day) the list starts on. Pure.
import type { ClockSpec } from "@/features/clock/types";
import { workdayOf } from "@/features/clock/calendar";
import { DAY_MS } from "@/lib/utils/time";

export type DecisionPeriod = "30" | "90" | "year" | "all";


/** The period an address names; anything else is the default, 90 days. */
export const decisionPeriodOf = (raw: string | undefined): DecisionPeriod => (raw === "30" || raw === "year" || raw === "all" ? raw : "90");

/** The company's day now: working days of its calendar, or the simulated day of a demo company. */
export const clockDay = (clock: ClockSpec, demoDay: number, now: Date): number => (clock.mode === "workdays" ? workdayOf(now, clock.calendar) : demoDay);

/** The first day of the period; undefined for all of it. "year" starts after 31 December (a demo company: 365 days back). */
export function periodStart(period: DecisionPeriod, clock: ClockSpec, demoDay: number, now: Date): number | undefined {
  if (period === "all") return undefined;
  if (clock.mode !== "workdays") return demoDay - (period === "year" ? 365 : Number(period));
  if (period === "year") return workdayOf(new Date(`${now.getUTCFullYear() - 1}-12-31T12:00:00Z`), clock.calendar) + 1;
  return workdayOf(new Date(now.getTime() - Number(period) * DAY_MS), clock.calendar);
}
