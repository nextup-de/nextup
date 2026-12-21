// The company clock's types and constants (docs/plans CLK, D6/D8). Import-free, so lib/db can read them
// without pulling in feature code; index.ts re-exports them with the calendar row parser.
export const REGIONS = [
  "DE", "DE-BW", "DE-BY", "DE-BE", "DE-BB", "DE-HB", "DE-HH", "DE-HE", "DE-MV", "DE-NI", "DE-NW", "DE-RP", "DE-SL", "DE-SN", "DE-ST", "DE-SH", "DE-TH",
] as const;
export type Region = (typeof REGIONS)[number];

/** workdays are ISO weekdays, 1 = Monday ... 7 = Sunday; the extra lists hold ISO dates (yyyy-mm-dd). */
export type CalendarSpec = { region: Region; workdays: number[]; extraHolidays: string[]; extraWorkdays: string[] };

export const DEFAULT_CALENDAR: CalendarSpec = { region: "DE", workdays: [1, 2, 3, 4, 5], extraHolidays: [], extraWorkdays: [] };

/** demo = the simulated day counter; workdays = the real calendar of the company. */
export type ClockSpec = { mode: "demo" } | { mode: "workdays"; calendar: CalendarSpec };

export const DEMO_CLOCK: ClockSpec = { mode: "demo" };
