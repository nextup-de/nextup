import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as metrics from "@/features/metrics";

describe("MET progress without people", () => {
  it("exports no contributors and ProgressView renders no per-person list", () => {
    expect("contributors" in metrics).toBe(false);
    const src = readFileSync("src/components/dashboard/shared/ProgressView.tsx", "utf8");
    expect(src).not.toContain("contributors(");
    expect(src).not.toContain("persona.who.handle");
  });
});
