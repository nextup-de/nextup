// What the idea benchmarks compare with, loaded on the server for one company: its routing map,
// its goals and the cases already raised that the person asking may open. Used by the turn route and
// by publishing, so the number the server gates on is computed from the same facts the page was shown.
import { emptyLog, type EventLog } from "@/features/cases/events";
import { reduce, type ReducedCase, type State } from "@/features/cases/reducer";
import { seedFor } from "@/features/demo";
import type { Seed } from "@/features/demo/types";
import type { BenchmarkContext, BenchmarkPart } from "@/features/ideas/benchmarks";
import { ideaContext, scoreDraft } from "@/features/ideas/drafts";
import { ideaFromTurns } from "@/features/ideas/coach";
import { latestReading } from "@/features/ideas/reading";
import type { ReducedProject } from "@/features/projects/types";
import { hasDatabase } from "@/lib/db/client";
import { loadLogForSlug } from "@/lib/db/events";
import { getDraft } from "@/server/read-models/idea-draft";
import { caseFilterFor, type LogViewer } from "@/lib/db/viewer-log";

// Who an idea's comparison is for. A title they could not open must not come back to them, not in a
// hint and not through a model. Null: nobody signed in, so only the local demo's own seed counts.
export type Audience = (LogViewer & { companyId: string }) | null;

export async function casesFor(state: { cases: ReducedCase[]; projects: ReducedProject[] }, audience: Audience): Promise<ReducedCase[]> {
  if (!audience) return hasDatabase() ? [] : state.cases;
  return state.cases.filter(await caseFilterFor(audience.companyId, audience, state.projects));
}

/** The company's seed, its whole log and the state it reduces to. */
export async function loadCompanyLog(slug: string): Promise<{ seed: Seed; log: EventLog; state: State }> {
  const seed = await seedFor(slug);
  const log = (hasDatabase() ? await loadLogForSlug(slug) : null) ?? emptyLog();
  return { seed, log, state: reduce(seed, log) };
}

/** The company as one author's idea is compared with it: `cases` are the ones they may open. Loaded once per request and passed on. */
export type IdeaCompany = Awaited<ReturnType<typeof loadCompanyLog>> & { cases: ReducedCase[] };

export async function loadIdeaCompany(slug: string, audience: Audience): Promise<IdeaCompany> {
  const company = await loadCompanyLog(slug);
  return { ...company, cases: await casesFor(company.state, audience) };
}

export const benchmarksOf = ({ seed, cases }: IdeaCompany): BenchmarkContext => ideaContext(seed.routes, seed.goals, cases, seed.spend);

export async function serverIdeaContext(slug: string, audience: Audience): Promise<BenchmarkContext> {
  return benchmarksOf(await loadIdeaCompany(slug, audience));
}

/** What a published draft becomes: the case's title and body, and the snapshot the draft keeps. */
export type DraftToPublish = { title: string; body: string; overall: number; scores: BenchmarkPart[] };

/**
 * The viewer's draft as it would be published, or null when it is not theirs or no longer open. The score is
 * recomputed from the stored turns; it does not gate publishing - the author decides when it is ready.
 */
export async function draftToPublish(slug: string, viewer: NonNullable<Audience>, draftId: string): Promise<DraftToPublish | null> {
  const d = await getDraft(viewer.companyId, viewer.userId, draftId);
  if (!d || d.status !== "draft") return null;
  const score = scoreDraft(d, await serverIdeaContext(slug, viewer));
  const idea = ideaFromTurns(d.turns);
  // The number the author was shown.
  return { title: d.title || idea.title, body: idea.body, overall: latestReading(d.turns)?.overall ?? score.overall, scores: score.parts };
}
