// What the idea benchmarks compare with, loaded on the server for one company: its routing map,
// its goals and the cases already raised that the person asking may open. Used by the turn route and
// by publishing, so the number the server gates on is computed from the same facts the page was shown.
import { emptyLog, type CaseEventType, type EventLog } from "@/features/cases/events";
import { reduce, type ReducedCase } from "@/features/cases/reducer";
import { seedFor } from "@/server/company-seed";
import type { Seed } from "@/features/company/types";
import type { BenchmarkContext, BenchmarkPart } from "@/features/ideas/benchmarks";
import { ideaContext, scoreDraft } from "@/features/ideas/drafts";
import { ideaFromTurns } from "@/features/ideas/coach";
import { latestReading } from "@/features/ideas/reading";
import type { ReducedProject } from "@/features/projects/types";
import { hasDatabase } from "@/lib/db/client";
import { companyIdBySlug } from "@/lib/db/companies";
import { loadLogAround, loadLogForSlug, raisesPage } from "@/lib/db/events";
import { getDraft } from "@/server/read-models/idea-draft";
import { caseFilterFor, type LogViewer } from "@/lib/db/viewer-log";

// Who an idea's comparison is for. A title they could not open must not come back to them, not in a
// hint and not through a model. Null: nobody signed in, so only the local demo's own seed counts.
export type Audience = (LogViewer & { companyId: string }) | null;

export async function casesFor(state: { cases: ReducedCase[]; projects: ReducedProject[] }, audience: Audience): Promise<ReducedCase[]> {
  if (!audience) return hasDatabase() ? [] : state.cases;
  return state.cases.filter(await caseFilterFor(audience.companyId, audience, state.projects));
}

/** How many raises one page of `raisedBefore` reads: a model gets 80 earlier items, and some cases stay home. */
const RAISES_PAGE = 120;

const newestFirst = (cases: readonly ReducedCase[]) => [...cases].sort((a, b) => b.raisedDay - a.raisedDay);

/**
 * The company's cases as they stand, the last raised first, page by page: each page reads only the events around its own
 * cases, so a caller that stops early leaves the rest of the log in the database. The order is the whole log's: the last day
 * first, and within one day the seed's cases before the raised ones, those in the order they were raised.
 * tests/db/brain-reads.test.ts compares with the whole log.
 */
export async function* raisedBefore(slug: string, seed: Seed): AsyncGenerator<ReducedCase[]> {
  const companyId = hasDatabase() ? await companyIdBySlug(slug) : null;
  if (companyId === null) {
    yield newestFirst(reduce(seed, emptyLog()).cases);
    return;
  }
  const done = new Set<string>();
  for (let page = 0; ; page++) {
    const raises = await raisesPage(companyId, page * RAISES_PAGE, RAISES_PAGE); // sequential: the next page only when this one was not enough
    const last = raises.length < RAISES_PAGE;
    const until = last ? -Infinity : raises[raises.length - 1].day;
    const seeded = seed.cases.filter((c) => (c.raisedDay ?? 0) >= until).map((c) => c.id);
    const ids = new Set([...seeded, ...raises.map((r) => r.targetId)].filter((id) => !done.has(id)));
    ids.forEach((id) => done.add(id));
    if (ids.size > 0) {
      const state = reduce(seed, await loadLogAround(companyId, seed, [...ids])); // sequential: this page's own cases
      yield newestFirst(state.cases.filter((c) => ids.has(c.id)));
    }
    if (last) return;
  }
}

/** One case as the whole log has it, with the log around it; null when the company has no such case. */
export async function caseWithLog(slug: string, seed: Seed, caseId: string): Promise<{ found: ReducedCase; log: EventLog } | null> {
  const companyId = hasDatabase() ? await companyIdBySlug(slug) : null;
  const log = companyId === null ? emptyLog() : await loadLogAround(companyId, seed, [caseId]);
  const found = reduce(seed, log).cases.find((c) => c.id === caseId);
  return found ? { found, log } : null;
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

/** What an idea is compared by. */
type IdeaCase = Pick<ReducedCase, "id" | "title" | "from" | "age" | "status" | "open" | "raisedDay">;
/** The company as one author's idea is compared with it: `cases` are the ones they may open. Loaded once per request and passed on. */
export type IdeaCompany = { seed: Seed; cases: IdeaCase[] };

export async function loadIdeaCompany(slug: string, audience: Audience): Promise<IdeaCompany> {
  const seed = await seedFor(slug);
  const log = (hasDatabase() ? await loadLogForSlug(slug, new Date(), UNREAD) : null) ?? emptyLog();
  const cases = await casesFor(reduce(seed, log), audience);
  return { seed, cases: cases.map(({ id, title, from, age, status, open, raisedDay }) => ({ id, title, from, age, status, open, raisedDay })) };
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
