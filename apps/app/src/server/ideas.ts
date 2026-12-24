// What the idea benchmarks compare with, loaded on the server for one company: its routing map,
// its goals and the cases already raised that the person asking may open. Used by the turn route and
// by publishing, so the number the server gates on is computed from the same facts the page was shown.
import { emptyLog, type CaseEventType, type EventLog } from "@/features/cases/events";
import { reduce, type ReducedCase, type State } from "@/features/cases/reducer";
import { hasClosedAudience } from "@/features/cases/visibility";
import { seedFor } from "@/server/company-seed";
import type { Seed } from "@/features/company/types";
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

/**
 * What says nothing about IdeaCase or about who may open a case (features/cases/visibility.ts accessKeys): neither the event
 * itself nor a later one that depends on it. A list of what is left out, so a new event type is read until somebody has checked it.
 * tests/db/idea-company.test.ts compares with the whole log.
 */
const UNREAD: readonly CaseEventType[] = [
  "case.commented", "case.chat.seen", "case.read", "case.affected", "case.unaffected", "case.followed", "case.unfollowed", "case.linked", "case.folder", "case.costed",
  "case.step.reminded", "idea.cosigned", "idea.uncosigned", "idea.asked",
  "project.commented", "project.linked", "project.sync", "project.goal", "project.renamed", "project.template", "project.start.moved", "project.baseline.confirmed",
  "project.step.added", "project.step.moved", "project.step.edited", "project.step.commented", "project.step.checklist",
  "project.milestone.added", "project.milestone.edited", "project.help.asked", "project.update", "project.howwework", "project.doneby.moved", "project.paused", "project.resumed",
  "project.measured", "project.measure.questioned", "project.measure.confirmed", "project.claimed",
  "project.page.added", "project.page.edited", "project.page.merged", "project.page.moved", "project.page.removed", "project.page.restored", "project.page.unmerged",
  "project.tool.added", "project.tool.edited", "project.tool.moved", "project.tool.removed", "project.tool.restored",
  "agent.accepted", "agent.dismissed", "agent.planned", "agent.ran", "agent.suggested", "agent.switched",
];

/** What an idea is compared by. `closed`: the raiser chose who sees it, so its title goes to no model (server/brain.ts). */
type IdeaCase = Pick<ReducedCase, "id" | "title" | "from" | "age" | "status" | "open" | "raisedDay"> & { closed: boolean };
/** The company as one author's idea is compared with it: `cases` are the ones they may open. Loaded once per request and passed on. */
export type IdeaCompany = { seed: Seed; cases: IdeaCase[] };

export async function loadIdeaCompany(slug: string, audience: Audience): Promise<IdeaCompany> {
  const seed = await seedFor(slug);
  const log = (hasDatabase() ? await loadLogForSlug(slug, new Date(), UNREAD) : null) ?? emptyLog();
  const cases = await casesFor(reduce(seed, log), audience);
  return {
    seed,
    cases: cases.map((c) => ({
      id: c.id, title: c.title, from: c.from, age: c.age, status: c.status, open: c.open, raisedDay: c.raisedDay, closed: hasClosedAudience(c),
    })),
  };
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
