// An idea draft as the studio shows it: the stored rows (lib/db/ideas.ts) with the brain's reading of each turn
// checked against its schema. Only the author's own draft is ever found.
import type { DraftView } from "@/features/ideas/drafts";
import type { BenchmarkPart } from "@/features/ideas/types";
import { readingOf } from "@/features/ideas/reading";
import { draftRows, draftSummary } from "@/lib/db/ideas";

export async function getDraft(companyId: string, userId: string, id: string): Promise<DraftView | null> {
  const rows = await draftRows(companyId, userId, id);
  if (!rows) return null;
  const { draft: d, turns } = rows;
  return {
    ...draftSummary(d),
    scores: (d.scores as unknown as BenchmarkPart[]) ?? [],
    affected: d.affected,
    attachments: d.attachments,
    turns: turns.map((t) => ({ id: t.id, role: t.role === "assistant" ? "assistant" : "user", text: t.text, overall: t.overall, at: t.createdAt.toISOString(), reading: readingOf(t.reading) })),
  };
}
