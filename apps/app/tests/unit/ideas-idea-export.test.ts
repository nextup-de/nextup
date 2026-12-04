// An idea on the desk as the export sheet (features/ideas/idea-export.ts): the brief's text, who it affects, the lines and the AI's reading.
import { describe, expect, it } from "vitest";
import { exportHtml, exportParts } from "@/features/ideas/export";
import type { IdeaBrief } from "@/features/ideas/brief";
import { ideaExport } from "@/features/ideas/idea-export";

const brief = {
  author: { name: "J. Schmidt" }, description: "Let the MES print the sheet.", context: "Line 3, twelve changeovers a shift.",
  depts: [{ name: "Quality" }], people: [{ name: "H. Sander" }], prompts: [{ label: "Impact", text: "4 hours a shift" }],
  recText: "Pilot", summary: "The case score is 83 / 100.", score: 83, scores: [{ label: "Value", value: 80 }, { label: "Fit", value: 85 }],
} as unknown as IdeaBrief;

describe("IDEA export", () => {
  it("fills the export sheet from the brief, with the byline and the AI's reading", () => {
    const d = ideaExport({ kind: "idea", title: "Changeover sheet", fromDept: "Production" }, brief, "28 Nov", { goesTo: "T. Vogel" });
    expect(d).toMatchObject({ title: "Changeover sheet", summary: "Let the MES print the sheet.", meta: "J. Schmidt · Production · 28 Nov", receiver: "T. Vogel" });
    expect(d.analysis).toMatchObject({ rec: "Pilot", overall: 83, scores: [{ label: "Value", val: "80" }, { label: "Fit", val: "85" }] });
    expect(exportParts(d).rows.map(([k]) => k)).toContain("Impact");
    const html = exportHtml(d);
    expect(html).toContain("Changeover sheet");
    expect(html).toContain("4 hours a shift");
  });
});
