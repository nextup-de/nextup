// The idea studio's stored shapes, shared with the database layer (lib/db/ideas.ts). No imports.

export type BenchmarkId = "fit" | "impact" | "feasibility" | "clarity";
export type BenchmarkPart = { id: BenchmarkId; label: string; value: number; found: string[]; missing: string[] };

export const DEFAULT_PUBLISH_THRESHOLD = 70;

export type DraftStatus = "draft" | "published" | "discarded";
export type DraftSummary = { id: string; title: string; status: DraftStatus; overall: number; updatedAt: string; caseId: string | null };
