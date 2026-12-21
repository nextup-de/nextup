import { describe, expect, it } from "vitest";
import { barHeights, shares, trendLabels } from "@/features/metrics/dashboard";
import { createT } from "@/i18n";

describe("dashboard metrics", () => {
  it("keeps bars above the floor", () => {
    expect(barHeights([0, 50, 100], 12)).toEqual([12, 50, 100]);
    expect(barHeights([0, 0], 4)).toEqual([4, 4]);
  });

  it("rounds shares of the total", () => {
    expect(shares([22, 19, 31, 14, 52])).toEqual([16, 14, 22, 10, 38]);
    expect(shares([0, 0])).toEqual([0, 0]);
  });
});

describe("trend labels", () => {
  const en = createT("en"), de = createT("de");
  const steps = (dates: (string | null)[]) => dates.map((endDate) => ({ endDate }));

  it("names each step by the month its last day falls in, never a step number", () => {
    const trend = steps(["2026-06-12", "2026-07-24", "2026-09-04", "2026-10-16", "2026-11-27"]);
    expect(trendLabels(trend, en)).toEqual(["Jun", "Jul", "Sep", "Oct", "Nov"]);
    expect(trendLabels(trend, de)).toEqual(["Jun", "Jul", "Sep", "Okt", "Nov"]);
    expect(trendLabels(trend, de).join(" ")).not.toMatch(/−|-\d/);
  });

  it("adds the year when the steps cross one", () => {
    expect(trendLabels(steps(["2025-12-10", "2026-01-23"]), en)).toEqual(["Dec ’25", "Jan ’26"]);
  });

  it("counts back from now in a simulated company, which has no calendar", () => {
    expect(trendLabels(steps([null, null, null]), en)).toEqual(["2 mo ago", "1 mo ago", "now"]);
    expect(trendLabels(steps([null, null]), de)).toEqual(["vor 1 Mon.", "jetzt"]);
  });
});
