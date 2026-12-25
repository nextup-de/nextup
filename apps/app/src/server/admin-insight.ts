// The two read-only admin pages for the software team: what each company's knowledge looks like
// (and what a model would be told), and how the router's proposals fared. Every function checks
// the admin cookie itself - they are also reached from a route handler, not only from a page.
import { isAdmin } from "@/server/admin-auth";
import { SEED } from "@/features/demo/seed";
import { DEMO_GOALS } from "@/features/demo/structure";
import { companyBrief, NO_KNOWLEDGE, rowsFromSeed, type Knowledge, type Profile } from "@/features/knowledge";
import { decisionRows, type DecisionRow } from "@/features/admin/decisions";
import type { Route } from "@/features/company/types";
import { getDb, hasDatabase } from "@/lib/db/client";
import { companySeed } from "@/lib/db/companies";
import { decisionInputs } from "@/server/read-models/admin-decisions";
import { loadKnowledge, loadProfile } from "@/lib/db/knowledge";
import { assistStats, listDocuments, loadAssistSettings, type AssistSettings, type AssistStats } from "@/lib/db/assist";
import { loadAiSettings } from "@/lib/db/ai";
import { loadAiBudget } from "@/lib/db/ai-usage";
import type { AiBudget } from "@/features/ai/budget";
import type { AiSettings } from "@/features/ai/settings";
import { ideaStats, loadPublishThreshold } from "@/lib/db/ideas";
import { inventoryCounts } from "@/server/read-models/inventory";
import { dataInventory, documentsByClass, type ClassRow, type InventoryFacts, type KnowledgeFrom, type SourceCard } from "@/features/admin/data";
import { DEFAULT_CEILING, type Level } from "@/features/assist/classify";

export type KnowledgeView = { knowledge: Knowledge; profile: Profile | null; brief: string; source: "tables" | "demo" | "none" };

/** One company's knowledge. Without a database it is the built-in demo company's, labelled so. */
export async function knowledgeView(companyId: string | null): Promise<KnowledgeView> {
  if (!(await isAdmin())) return { knowledge: NO_KNOWLEDGE, profile: null, brief: "", source: "none" };
  if (!hasDatabase() || !companyId) {
    let n = 0;
    const knowledge = rowsFromSeed(SEED, DEMO_GOALS, () => "demo" + ++n);
    return { knowledge, profile: null, brief: companyBrief(knowledge, null), source: "demo" };
  }
  const [knowledge, profile] = await Promise.all([loadKnowledge(companyId), loadProfile(companyId)]);
  const source = knowledge.units.length ? "tables" : "none";
  return { knowledge, profile, brief: source === "tables" ? companyBrief(knowledge, profile) : "", source };
}

export type DataView = {
  cards: SourceCard[];
  classes: ClassRow[];
  ceiling: Level;
  /** The assistant's switches; null without a database, where nothing is stored. */
  ai: AssistSettings | null;
  from: KnowledgeFrom;
} | null;

/**
 * What NextUp holds for one company, one card per source (features/admin/data.ts). Counts only.
 * Without a database it is the built-in demo company, labelled so; null when the admin is signed out.
 */
export async function dataView(company: { id: string; entraTenantId: string | null; people: number } | null, live: boolean): Promise<DataView> {
  if (!(await isAdmin())) return null;
  const k = await knowledgeView(live && company ? company.id : null);
  const people = company?.people ?? 0;
  const entra = Boolean(company?.entraTenantId);
  if (!live || !company) {
    const facts: InventoryFacts = {
      people, entra, knowledge: k.knowledge, knowledgeFrom: k.source,
      updated: { org: null, routing: null, goals: null }, documents: [], ceiling: DEFAULT_CEILING, n8n: { events: 0, last: null },
    };
    return { cards: dataInventory(facts), classes: documentsByClass([], DEFAULT_CEILING), ceiling: DEFAULT_CEILING, ai: null, from: k.source };
  }
  const [counts, settings] = await Promise.all([inventoryCounts(company.id), loadAssistSettings(company.id)]);
  const facts: InventoryFacts = { people, entra, knowledge: k.knowledge, knowledgeFrom: k.source, ceiling: settings.ceiling, ...counts };
  return { cards: dataInventory(facts), classes: documentsByClass(counts.documents, settings.ceiling), ceiling: settings.ceiling, ai: settings, from: k.source };
}

type CompanyRef = { id: string; slug: string };

/** company slug -> its routing table, read the way the pages read it (tables over seedJson). */
async function companyRoutes(companies: readonly CompanyRef[]): Promise<Record<string, Route[]>> {
  if (companies.length === 0) return {};
  // bounded: the companies it was given
  const rows = await getDb().company.findMany({ where: { id: { in: companies.map((c) => c.id) } }, select: { id: true, slug: true, seedJson: true } });
  const entries = await Promise.all(
    rows.map(async (c) => {
      try {
        return [c.slug, (await companySeed(c)).routes] as const;
      } catch {
        return [c.slug, [] as Route[]] as const; // a broken blob shows bare ids rather than breaking the page
      }
    }),
  );
  return Object.fromEntries(entries);
}

export type DecisionData = { rows: DecisionRow[]; routeNames: Record<string, Record<string, string>> };

/** The newest raises of one company - the console's own - as decision rows, plus route names to show them with. */
export async function decisionData(company: CompanyRef, limit = 200): Promise<DecisionData> {
  if (!(await isAdmin()) || !hasDatabase()) return { rows: [], routeNames: {} };
  const [inputs, routes] = await Promise.all([decisionInputs([company], limit), companyRoutes([company])]);
  const rows = decisionRows(
    inputs.map((d) => {
      const route = routes[d.company]?.find((r) => r.id === (d.payload.proposal?.routeId ?? d.payload.routeId));
      const desks = [d.payload.assignee, route?.owner.name, route?.deputy].filter((x): x is string => Boolean(x));
      return { ...d, desks };
    }),
    company.id,
  );
  const routeNames = Object.fromEntries(Object.entries(routes).map(([slug, rs]) => [slug, Object.fromEntries(rs.map((r) => [r.id, r.type]))]));
  return { rows, routeNames };
}

export type AssistantView = {
  settings: AssistSettings;
  /** The company's own choice and model (features/ai), not the environment's. */
  provider: AiSettings;
  stats: AssistStats;
  documents: Awaited<ReturnType<typeof listDocuments>>;
  /** The month's budget for model calls and what is spent of it. */
  budget: AiBudget;
} | null;

/** The raise-page assistant for one company: its switches, 30 days of counts, the documents it may search. */
export async function assistantView(companyId: string | null): Promise<AssistantView> {
  if (!(await isAdmin()) || !hasDatabase() || !companyId) return null;
  const since = new Date(Date.now() - 30 * 86_400_000);
  const company = await getDb().company.findUnique({ where: { id: companyId }, select: { stage: true } });
  const [settings, stats, documents, ai, budget] = await Promise.all([
    loadAssistSettings(companyId), assistStats(companyId, since), listDocuments(companyId), loadAiSettings(companyId, company?.stage ?? "demo"), loadAiBudget(companyId),
  ]);
  return { settings, provider: ai.settings, stats, documents, budget };
}

export type IdeasView = { threshold: number; drafts: number; published: number } | null;

/** The idea studio for one company: its publish line and how many drafts exist - counts only, never whose (docs/IDEAS.md). */
export async function ideasView(companyId: string | null): Promise<IdeasView> {
  if (!(await isAdmin()) || !hasDatabase() || !companyId) return null;
  const [threshold, stats] = await Promise.all([loadPublishThreshold(companyId), ideaStats(companyId)]);
  return { threshold, ...stats };
}
