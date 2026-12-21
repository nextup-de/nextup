// Compare versions (features/cases/diff.ts): the words that went out and the ones that came in.
import { describe, expect, it } from "vitest";
import { diffWords } from "@/features/cases/diff";

const join = (parts: { text: string; kind: string }[], kind: string) => parts.filter((p) => p.kind === kind).map((p) => p.text.trim()).join("|");

describe("DIFF words", () => {
  it("marks what went out on the left and what came in on the right, the rest the same", () => {
    const d = diffWords("We type the values. Twelve changeovers a shift.", "We type the values. Let the MES print the sheet.");
    expect(join(d.before, "gone")).toContain("Twelve");
    expect(join(d.after, "new")).toContain("MES");
    expect(d.before.map((p) => p.text).join("")).toBe("We type the values. Twelve changeovers a shift.");
    expect(d.after.map((p) => p.text).join("")).toBe("We type the values. Let the MES print the sheet.");
  });
  it("the same text has nothing gone or new; an empty side is all new", () => {
    expect(diffWords("Same text", "Same text").after.every((p) => p.kind === "same")).toBe(true);
    expect(diffWords("", "All new").after).toEqual([{ text: "All new", kind: "new" }]);
  });
});
