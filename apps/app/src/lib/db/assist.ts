// The raise-page assistant's tables: documents to search, the audit of every turn, the company's
// switches. docs/ASSISTANT.md. Every query names the company; the one raw query (full-text search,
// which Prisma cannot express) names it in SQL and re-applies the classification ceiling there.
import { LEVELS, ceilingOf, rank, type Level } from "@/features/assist/classify";
import { expandTerms, stem } from "@/features/assist/terms";
import { WHOLE_DOC_CHARS, type DocHit, type Source } from "@/features/assist/tools";
import type { Hits } from "@/features/assist/types";
import { effectiveRules } from "@/features/privacy/retention";
import { getDb } from "./client";

export type AssistSettings = {
  enabled: boolean;
  ceiling: Level;
  retentionDays: number;
  dpaSignedAt: Date | null;
  patterns: string[];
  rules: string;
};

export async function loadAssistSettings(companyId: string): Promise<AssistSettings> {
  const db = getDb();
  const [cfg, profile, rule] = await Promise.all([
    db.companyConfig.findUnique({
      where: { companyId },
      select: { assistant: true, classificationCeiling: true, retentionDays: true, dpaSignedAt: true, redactPatterns: true },
    }),
    db.companyProfile.findUnique({ where: { companyId }, select: { complianceRules: true } }),
    db.retentionRule.findUnique({ where: { companyId_kind: { companyId, kind: "assist_turns" } }, select: { kind: true, keepDays: true } }),
  ]);
  return {
    enabled: cfg?.assistant ?? false,
    ceiling: ceilingOf(cfg?.classificationCeiling),
    // The assist_turns rule first, else CompanyConfig.retentionDays, else 90.
    retentionDays: effectiveRules(rule ? [rule] : [], cfg).assist_turns ?? 90,
    dpaSignedAt: cfg?.dpaSignedAt ?? null,
    patterns: cfg?.redactPatterns ?? [],
    rules: profile?.complianceRules ?? "",
  };
}

/** CompanyConfig.aiRouting: may the brain propose the routing of a raised idea. */
export async function loadAiRouting(companyId: string): Promise<boolean> {
  const cfg = await getDb().companyConfig.findUnique({ where: { companyId }, select: { aiRouting: true } });
  return cfg?.aiRouting ?? false;
}

/**
 * Search terms as an OR tsquery: letters and digits only, so nothing reaches to_tsquery unescaped.
 * Stop words out, each word as its light German stem with a prefix match, plus its German/English
 * glossary twins (features/assist/terms.ts): "Bestellungen" finds "bestellen", "spare parts" finds
 * "Ersatzteile". The index stays the `simple` one; the stemming happens on the query side only.
 */
export function tsQuery(text: string): string {
  const { own, twins } = expandTerms(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [], MAX_TERMS);
  const words = [...new Set([...own, ...twins].map(stem))].filter((w) => /^[\p{L}\p{N}]+$/u.test(w));
  return words.map((w) => w + ":*").join(" | ");
}

const MAX_TERMS = 20;
/** Most hits one search returns. The assistant asks for 8 (features/assist/tools.ts). */
const MAX_DOC_HITS = 10;

type DocRow = { id: string; title: string; snippet: string; classification: string; source: string; text: string | null };

/**
 * Best match first; on a tie the shorter title, so "Richtlinie" comes before its "Richtlinie - Kopie".
 * Each hit carries an excerpt around the search words, and its whole text when the document is at most
 * WHOLE_DOC_CHARS long (the tool decides whether that goes to the model, features/assist/tools.ts).
 */
export async function searchDocuments(companyId: string, ceiling: Level, text: string, limit = 4): Promise<DocHit[]> {
  const q = tsQuery(text);
  if (!q) return [];
  const allowed = LEVELS.filter((l) => rank(l) <= rank(ceilingOf(ceiling)));
  return getDb().$queryRaw<DocRow[]>`
    SELECT "id", "title", "classification", "source",
           ts_headline('simple', "body", to_tsquery('simple', ${q}), 'MaxWords=60, MinWords=20, StartSel="", StopSel=""') AS "snippet",
           CASE WHEN length("body") <= ${WHOLE_DOC_CHARS} THEN "body" END AS "text"
    FROM "Document"
    WHERE "companyId" = ${companyId}
      AND "classification" = ANY(${allowed}::text[])
      AND "search" @@ to_tsquery('simple', ${q})
    ORDER BY ts_rank("search", to_tsquery('simple', ${q})) DESC, length("title") ASC, "updatedAt" DESC
    LIMIT ${Math.min(Math.max(limit, 1), MAX_DOC_HITS)}`;
}

export type DocumentInput = { source: string; externalId: string; title: string; body: string; classification: string };

/** Insert or update by (company, source, externalId). Returns how many rows were written. */
export async function upsertDocuments(companyId: string, docs: readonly DocumentInput[]): Promise<number> {
  const db = getDb();
  // sequential: an upsert has no batch form; the array runs as one transaction
  await db.$transaction(docs.map((d) => db.document.upsert({
    where: { companyId_source_externalId: { companyId, source: d.source, externalId: d.externalId } },
    create: { companyId, ...d },
    update: { title: d.title, body: d.body, classification: d.classification },
  })));
  return docs.length;
}

/** Removes one document of this company. False when it was not there (or not this company's). */
export async function deleteDocument(companyId: string, id: string): Promise<boolean> {
  const r = await getDb().document.deleteMany({ where: { companyId, id } });
  return r.count > 0;
}

export async function listDocuments(companyId: string) {
  return getDb().document.findMany({
    where: { companyId },
    orderBy: { updatedAt: "desc" },
    take: 200,
    select: { id: true, source: true, externalId: true, title: true, classification: true, updatedAt: true },
  });
}

export type TurnInput = {
  userId: string | null;
  sessionId: string;
  role: "user" | "assistant";
  text: string;
  sources?: Source[];
  redactions?: Hits;
  blocked?: boolean;
  unsourced?: boolean;
  model?: string;
  promptVersion?: string;
  latencyMs?: number;
  tokensIn?: number;
  tokensOut?: number;
};

/** Stores the turns and returns the id of the last one (the answer the employee rates). */
export async function recordTurns(companyId: string, turns: readonly TurnInput[]): Promise<string | null> {
  // One insert. Each turn is a millisecond after the one before, so the order they were spoken in stays the order of
  // createdAt, and the last turn is the one with the latest.
  if (turns.length === 0) return null;
  const at = Date.now();
  const rows = await getDb().assistTurn.createManyAndReturn({
    data: turns.map((t, i) => ({
      createdAt: new Date(at + i), companyId, userId: t.userId, sessionId: t.sessionId, role: t.role, text: t.text,
      sources: t.sources ?? [], redactions: t.redactions ?? {}, blocked: t.blocked ?? false, unsourced: t.unsourced ?? false,
      model: t.model ?? "", promptVersion: t.promptVersion ?? "", latencyMs: t.latencyMs ?? 0, tokensIn: t.tokensIn ?? 0, tokensOut: t.tokensOut ?? 0,
    })),
    select: { id: true, createdAt: true },
  });
  return [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).at(-1)?.id ?? null;
}

/** Deletes turns older than the company's retention. Returns how many went. */
export async function purgeAssistTurns(companyId: string, retentionDays: number, now = new Date()): Promise<number> {
  const before = new Date(now.getTime() - Math.max(1, retentionDays) * 86_400_000);
  const r = await getDb().assistTurn.deleteMany({ where: { companyId, createdAt: { lt: before } } });
  return r.count;
}

export type AssistStats = { answers: number; solved: number; raised: number; unsourced: number; blocked: number; byModel: Record<string, number> };

/** Counts only - never who asked what. The admin view of the assistant (BetrVG §87). */
export async function assistStats(companyId: string, since: Date): Promise<AssistStats> {
  const db = getDb();
  const where = { companyId, createdAt: { gte: since } };
  const [answers, solved, raised, unsourced, blocked, models] = await Promise.all([
    db.assistTurn.count({ where: { ...where, role: "assistant" } }),
    db.assistTurn.count({ where: { ...where, role: "assistant", helpful: true } }),
    db.assistTurn.count({ where: { ...where, role: "assistant", raisedCaseId: { not: null } } }),
    db.assistTurn.count({ where: { ...where, role: "assistant", unsourced: true } }),
    db.assistTurn.count({ where: { ...where, role: "user", blocked: true } }),
    db.assistTurn.groupBy({ by: ["model"], where: { ...where, role: "assistant" }, _count: { _all: true } }),
  ]);
  return { answers, solved, raised, unsourced, blocked, byModel: Object.fromEntries(models.map((m) => [m.model || "?", m._count._all])) };
}
