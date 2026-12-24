// An AI brief as it is written down for an idea: part of a company's content (Seed.briefs) and of a raised idea.
// features/ideas/brief.ts reads it into the brief the inbox shows.

export type SourceKind = "PDF" | "XLSX" | "CSV" | "DOCX" | "PPTX" | "PNG" | "DATA" | "IDEA" | "WEB";
export type Source = { name: string; where: string; ext: SourceKind };

// Reasoning blocks. `c` lists source keys; they become numbered citations in numberBlocks().
export type Block =
  | { t: "text"; h: string; p: string; c: string[] }
  | { t: "facts"; items: { k: string; v: string; c: string[] }[] }
  | { t: "steps"; items: { label: string; owner: string; dur: string }[]; c: string[] }
  | { t: "compare"; title: string; rows: { label: string; value: number; display: string; us?: boolean }[]; c: string[] }
  | { t: "quote"; h: string; q: string; who: string; role: string; c: string[] }
  | { t: "split"; ups: { t: string; c: string[] }[]; downs: { t: string; c: string[] }[] };

export const SCORE_LABELS = ["Value", "Feasibility", "Cost", "Fit", "Risk"] as const;
export type ScoreLabel = (typeof SCORE_LABELS)[number];

// The decision a brief advises.
export type DecisionKey = "approve" | "pilot" | "info" | "route" | "decline";

export type BriefCiteField = "summary" | "lead" | "bars" | "after" | "rec" | "pattern" | "similar";

export type WrittenBrief = {
  description: string;
  context?: string;
  prompts: { label: string; text: string }[];
  files: { name: string; size: string }[];
  categories: string[];
  affects: { depts: string[]; people: string[]; ai: string[]; why: Record<string, string> };
  scores: { value: number; note: string; blocks: Block[] }[]; // one per SCORE_LABELS entry, value 0-100
  summary: string;
  lead: string;
  bars?: { title: string; rows: { label: string; value: number; display: string }[]; note: string };
  after: string;
  rec: DecisionKey;
  recText: string;
  next: string;
  by: string;
  timeline?: { title: string; steps: { when: string; what: string; now?: boolean }[] };
  questions: string[];
  pattern: string;
  similar: { title: string; where: string; status: string; match: number | null; note?: string }[];
  routing: { name: string; role: string; why: string }[];
  cites: Partial<Record<BriefCiteField, string[]>>;
  sources: Record<string, Source>;
  feed: { supporters: number; sentiment: string; comments: { name: string; role: string; text: string; daysAgo: number }[] };
};
