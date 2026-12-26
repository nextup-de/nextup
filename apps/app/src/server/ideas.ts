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
import { openCaseIds, visibleRaisesPage } from "@/lib/db/projections/readers";
import { caseFilterFor, keysOf, type LogViewer } from "@/lib/db/viewer-log";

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
 * tests/db/brain-reads.test.ts compares with the whole log. `mine`: only the cases this viewer may open, found by their CaseView rows
 * and judged by the rule itself.
 */
export async function* raisedBefore(slug: string, seed: Seed, mine?: { viewer: NonNullable<Audience>; keys: string[] }): AsyncGenerator<ReducedCase[]> {
  const companyId = hasDatabase() ? await companyIdBySlug(slug) : null;
  if (companyId === null) {
    yield newestFirst(reduce(seed, emptyLog()).cases);
    return;
  }
  const done = new Set<string>();
  for (let page = 0; ; page++) {
    const from = page * RAISES_PAGE;
    // sequential: the next page only when this one was not enough
    const raises = await (mine ? visibleRaisesPage(companyId, mine.keys, from, RAISES_PAGE) : raisesPage(companyId, from, RAISES_PAGE));
    const last = raises.length < RAISES_PAGE;
    const until = last ? -Infinity : raises[raises.length - 1].day;
    const seeded = seed.cases.filter((c) => (c.raisedDay ?? 0) >= until).map((c) => c.id);
    const ids = new Set([...seeded, ...raises.map((r) => r.targetId)].filter((id) => !done.has(id)));
    ids.forEach((id) => done.add(id));
    if (ids.size > 0) {
      const state = reduce(seed, await loadLogAround(companyId, seed, [...ids], undefined, mine ? UNREAD : [])); // sequential: this page's own cases
      const cases = mine ? await casesFor(state, mine.viewer) : state.cases;
      yield newestFirst(cases.filter((c) => ids.has(c.id)));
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
/**
 * The company as one author's idea is compared with it. `cases`: the open ones they may open, which the benchmarks ask "has this been said
 * before?". `earlier`: every case they may open, the last raised first, page by page, for a model that takes only the newest; what one caller
 * has read, the next gets without reading it again. Loaded once per request and passed on.
 */
export type IdeaCompany = { seed: Seed; cases: IdeaCase[]; earlier: () => AsyncGenerator<readonly IdeaCase[]> };

const ideaCase = ({ id, title, from, age, status, open, raisedDay }: ReducedCase): IdeaCase => ({ id, title, from, age, status, open, raisedDay });

/** The same pages for every caller, each read once and only when somebody asks for it. */
function shared<T>(source: AsyncGenerator<T>): () => AsyncGenerator<T> {
  const read: Promise<IteratorResult<T>>[] = [];
  return async function* () {
    for (let i = 0; ; i++) {
      const next = await (read[i] ??= source.next()); // sequential: page by page
      if (next.done) return;
      yield next.value;
    }
  };
}

async function* earlierOf(slug: string, seed: Seed, viewer: NonNullable<Audience>, keys: string[]): AsyncGenerator<IdeaCase[]> {
  for await (const page of raisedBefore(slug, seed, { viewer, keys })) yield page.map(ideaCase);
}
async function* onePage(cases: readonly ReducedCase[]): AsyncGenerator<IdeaCase[]> {
  yield newestFirst(cases).map(ideaCase);
}

/** Reads the events around the open cases this person may open, not the company's log; tests/db/idea-company.test.ts compares with that. */
export async function loadIdeaCompany(slug: string, audience: Audience): Promise<IdeaCompany> {
  const seed = await seedFor(slug);
  if (audience && hasDatabase()) {
    const { companyId } = audience, keys = await keysOf(companyId, audience);
    const ids = await openCaseIds(companyId, keys);
    if (ids !== null) {
      const mine = new Set([...ids, ...seed.cases.map((c) => c.id)]);
      const state = reduce(seed, await loadLogAround(companyId, seed, [...mine], undefined, UNREAD));
      const cases = (await casesFor(state, audience)).filter((c) => c.open && mine.has(c.id));
      return { seed, cases: cases.map(ideaCase), earlier: shared(earlierOf(slug, seed, audience, keys)) };
    }
  }
  // Nobody signed in, or a company without CaseView rows yet: from the whole log.
  const log = (audience && hasDatabase() ? await loadLogForSlug(slug, new Date(), UNREAD) : null) ?? emptyLog();
  const cases = await casesFor(reduce(seed, log), audience);
  return { seed, cases: cases.filter((c) => c.open).map(ideaCase), earlier: shared(onePage(cases)) };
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
