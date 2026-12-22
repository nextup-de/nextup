import { describe, expect, it } from "vitest";
import { clockDay, decisionPeriodOf, periodStart } from "@/features/cases/decision-period";
import { addWorkdays, dateOfWorkday } from "@/features/clock/calendar";
import { DEFAULT_CALENDAR, DEMO_CLOCK, type ClockSpec } from "@/features/clock";

const NOW = new Date("2026-12-22T11:00:00Z"); // a Tuesday
const WORK: ClockSpec = { mode: "workdays", calendar: DEFAULT_CALENDAR };

describe("decisionPeriodOf", () => {
  it("reads the four periods and falls back to 90 days", () => {
    expect(["30", "90", "year", "all"].map(decisionPeriodOf)).toEqual(["30", "90", "year", "all"]);
    expect([undefined, "", "7", "YEAR"].map(decisionPeriodOf)).toEqual(["90", "90", "90", "90"]);
  });
});

describe("clockDay", () => {
  it("is the calendar's working day, and the simulated day of a demo company", () => {
    expect(dateOfWorkday(clockDay(WORK, 12, NOW), DEFAULT_CALENDAR)).toBe("2026-12-22");
    expect(clockDay(DEMO_CLOCK, 12, NOW)).toBe(12);
  });
});

describe("periodStart", () => {
  const start = (p: "30" | "90" | "year") => dateOfWorkday(periodStart(p, WORK, 12, NOW)!, DEFAULT_CALENDAR);

  it("has no start for all of it", () => {
    expect(periodStart("all", WORK, 12, NOW)).toBeUndefined();
    expect(periodStart("all", DEMO_CLOCK, 12, NOW)).toBeUndefined();
  });

  it("goes back calendar days, to the last working day on or before that date", () => {
    expect(start("30")).toBe("2026-11-20"); // 22 Nov is a Sunday
    expect(start("90")).toBe("2026-09-23");
  });

  it("starts the year on its first working day", () => {
    expect(start("year")).toBe(addWorkdays("2025-12-31", 1, DEFAULT_CALENDAR));
    expect(start("year")).toBe("2026-01-02");
  });

  it("counts simulated days for a demo company", () => {
    expect([periodStart("30", DEMO_CLOCK, 400, NOW), periodStart("90", DEMO_CLOCK, 400, NOW), periodStart("year", DEMO_CLOCK, 400, NOW)]).toEqual([370, 310, 35]);
  });
});
