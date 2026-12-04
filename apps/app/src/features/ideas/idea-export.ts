// An idea on the desk as the export document (Paper "Inbox · ⋯ more menu": Export as PDF): the same A4 sheet a draft exports from Raise
// (features/ideas/export.ts), filled from the idea's brief - what was raised, who it affects, the lines, and what the AI found. Pure.
import type { ExportIdea } from "./export";
import type { IdeaBrief } from "./brief";

export function ideaExport(c: { kind: "idea" | "problem"; title: string; fromDept: string }, brief: IdeaBrief, raised: string, labels: { goesTo: string | null }): ExportIdea {
  return {
    kind: c.kind,
    title: c.title,
    summary: brief.description,
    context: brief.context ?? "",
    affected: [...brief.depts.map((d) => d.name), ...brief.people.map((p) => p.name)],
    prompts: brief.prompts,
    author: brief.author.name,
    meta: [brief.author.name, c.fromDept, raised].filter(Boolean).join(" · "),
    ...(labels.goesTo ? { receiver: labels.goesTo } : {}),
    analysis: {
      rec: brief.recText,
      why: brief.summary,
      overall: brief.score ?? Math.round(brief.scores.reduce((n, s) => n + s.value, 0) / Math.max(1, brief.scores.length)),
      scores: brief.scores.map((s) => ({ label: s.label, val: String(s.value) })),
    },
  };
}
