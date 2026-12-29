// The working days of a calendar are looked up once and kept (features/clock/calendar.ts). Here they are counted day by day, for calendars of every
// kind, asked in any order: what was asked before must never change an answer.
import { describe, expect, it } from "vitest";
import { addWorkdays, CLOCK_EPOCH, dateOfWorkday, isWorkday, workdayOf } from "@/features/clock/calendar";
import type { CalendarSpec } from "@/features/clock/types";

const CALENDARS: [string, () => CalendarSpec][] = [
  ["Monday to Friday", () => ({ region: "DE", workdays: [1, 2, 3, 4, 5], extraHolidays: [], extraWorkdays: [] })],
  ["another region with its own days", () => ({ region: "DE-BY", workdays: [1, 2, 3, 4, 5], extraHolidays: ["2025-12-24", "2026-12-24", "2026-12-31"], extraWorkdays: ["2026-02-07", "2025-01-04"] })],
  ["Saturdays too", () => ({ region: "DE-SN", workdays: [1, 2, 3, 4, 5, 6], extraHolidays: ["2026-07-20"], extraWorkdays: ["2026-07-20"] })],
  ["a few single days only", () => ({ region: "DE", workdays: [], extraHolidays: [], extraWorkdays: ["2025-03-01", "2025-03-09", "2026-05-01"] })],
];
const noon = (iso: string) => new Date(`${iso}T11:00:00Z`);
/** Every date after CLOCK_EPOCH, for two and a half years. */
const DATES = Array.from({ length: 900 }, (_, i) => new Date(Date.parse(CLOCK_EPOCH) + (i + 1) * 86_400_000).toISOString().slice(0, 10));

describe.each(CALENDARS)("%s", (_, make) => {
  const cal = make();
  const days = DATES.filter((d) => isWorkday(d, cal));

  it("numbers every date and finds every number, whatever was asked first", () => {
    for (const at of [450, 3, 899, 0, 451, 120]) expect(workdayOf(noon(DATES[at]), cal), DATES[at]).toBe(days.filter((d) => d <= DATES[at]).length);
    DATES.forEach((d) => expect(workdayOf(noon(d), make()), d).toBe(days.filter((x) => x <= d).length));
    for (const n of [days.length, 1, 2, days.length - 1]) expect(dateOfWorkday(n, make())).toBe(days[n - 1]);
    days.forEach((d, i) => expect(dateOfWorkday(i + 1, cal)).toBe(d));
  });

  it("is 0 on the first day and before it", () => {
    expect(workdayOf(noon(CLOCK_EPOCH), cal)).toBe(0);
    expect(workdayOf(noon("2024-06-01"), cal)).toBe(0);
  });
});

it("refuses a number that is no working day, and a calendar without any", () => {
  const cal = CALENDARS[0][1]();
  for (const n of [0, -1, 1.5, NaN]) expect(() => dateOfWorkday(n, cal)).toThrow(RangeError);
  expect(() => dateOfWorkday(1, { ...cal, workdays: [] })).toThrow(RangeError);
  expect(addWorkdays("2026-12-24", 1, cal)).toBe("2026-12-28");
});
