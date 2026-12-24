// API v1 reading: the company's state from its log, mapped to the canonical model. A v1 token acts for
// the company system, so private cases never leave. Each function returns null for "no such company or id".
import type { ApiV1Case, ApiV1CaseList, ApiV1DecisionList, ApiV1ListQuery, ApiV1Org, ApiV1Project, ApiV1ProjectList } from "@nextup/contracts/public";
import { reduce, type State } from "@/features/cases/reducer";
import { BadCursorError, caseRefOf, decidedAtMs, decisionOf, decodeCursor, isPrivate, orgOf, pageOf, projectRefOf, raisedAtMs, type Cursor, type MapCtx } from "@/features/api/map";
import { seedFor } from "@/server/company-seed";
import type { Seed } from "@/features/company/types";
import { companyIdBySlug } from "@/lib/db/companies";
import { dayOfCompany, loadLogAround } from "@/lib/db/events";
import { loadKnowledge } from "@/lib/db/knowledge";
import { projectDays, targetTimes, type Span } from "@/lib/db/log-index";
import { companyBaseUrl } from "@/server/case-notice";

type Query = Pick<ApiV1ListQuery, "cursor" | "limit">;
type Snap = { state: State; ctx: MapCtx };
type Entry<T> = Cursor & { data: T };

const DAY_MS = 86_400_000;

const snapOf = (slug: string, companyId: string, state: State, nowMs = Date.now()): Snap => ({
  state,
  ctx: { companyId, baseUrl: companyBaseUrl(slug), nowMs, day: state.day, seats: state.seats, projects: state.projects },
});

/**
 * One page of a list without reducing the whole company. `spans` says for every id between which times it can stand in
 * the list; from the newest on, the ids are reduced a page at a time, from their own part of the log, until the page is
 * full of entries newer than anything left. An id of the seed has no event time, so it is always reduced.
 */
async function pageFrom<T>(
  slug: string, companyId: string, seed: Seed, query: Query, nowMs: number,
  spans: readonly Span[], seedIds: readonly string[], entriesOf: (snap: Snap, ids: ReadonlySet<string>) => Entry<T>[],
): Promise<{ data: T[]; page: { nextCursor: string | null } }> {
  const after = afterOf(query);
  const inSeed = new Set(seedIds);
  const rest = [
    ...seedIds.map((id) => ({ id, to: Infinity })),
    ...spans.filter((x) => !inSeed.has(x.id) && (after === null || x.from <= after)).sort((a, b) => b.to - a.to),
  ];
  const step = query.limit + 1;
  const found: Entry<T>[] = [];
  for (let i = 0; ; i += step) {
    const ids = rest.slice(i, i + step).map((x) => x.id);
    if (ids.length > 0) found.push(...entriesOf(await snapshotOf(slug, companyId, ids, seed, nowMs), new Set(ids)));
    const next = rest[i + step];
    const page = pageOf(next ? found.filter((e) => e.at > next.to) : found, query);
    if (!next || page.nextCursor !== null) return { data: page.items.map((e) => e.data), page: { nextCursor: page.nextCursor } };
  }
}

/** The time a page starts after; null for the first page. Throws BadCursorError. */
function afterOf(query: Query): number | null {
  if (query.cursor === undefined) return null;
  const cursor = decodeCursor(query.cursor);
  if (!cursor) throw new BadCursorError();
  return cursor.at;
}

/**
 * These cases or projects: only the part of the log that decides it (lib/db/events.ts loadLogAround), which gives it the
 * same state as the whole log - with its project, and a project with its source cases. The one field that differs,
 * a project's `number`, is not in the API's model.
 */
async function snapshotOf(slug: string, companyId: string, ids: readonly string[], seed?: Seed, nowMs?: number): Promise<Snap> {
  const from = seed ?? (await seedFor(slug));
  return snapOf(slug, companyId, reduce(from, await loadLogAround(companyId, from, ids)), nowMs);
}

export async function listCases(slug: string, companyId: string, query: Query): Promise<ApiV1CaseList | null> {
  const after = afterOf(query);
  if (!(await companyIdBySlug(slug))) return null;
  const [seed, raised] = await Promise.all([seedFor(slug), targetTimes(companyId, "case.raised", after)]);
  return pageFrom(slug, companyId, seed, query, Date.now(), raised, seed.cases.map((c) => c.id), ({ state, ctx }, ids) =>
    state.cases.filter((c) => ids.has(c.id) && !isPrivate(c)).map((c) => ({ id: c.id, at: raisedAtMs(c, ctx), data: caseRefOf(c, ctx) })));
}

export async function getCase(slug: string, companyId: string, id: string): Promise<ApiV1Case | null> {
  const snap = await snapshotOf(slug, companyId, [id]);
  const kase = snap?.state.cases.find((c) => c.id === id);
  if (!snap || !kase || isPrivate(kase)) return null;
  return { data: caseRefOf(kase, snap.ctx) };
}

export async function listDecisions(slug: string, companyId: string, query: Query): Promise<ApiV1DecisionList | null> {
  const after = afterOf(query);
  if (!(await companyIdBySlug(slug))) return null;
  const [seed, decided] = await Promise.all([seedFor(slug), targetTimes(companyId, "case.decided", after)]);
  return pageFrom(slug, companyId, seed, query, Date.now(), decided, seed.cases.map((c) => c.id), ({ state, ctx }, ids) =>
    state.cases.flatMap((c) => {
      const d = !ids.has(c.id) || isPrivate(c) ? null : decisionOf(c, ctx);
      const at = decidedAtMs(c, ctx);
      return d && at !== null ? [{ id: d.id, at, data: d }] : [];
    }));
}

/** A project is hidden when the case it came from is private. */
function projectVisible(snap: Snap, sources: readonly string[]): boolean {
  const first = sources[0];
  const kase = first ? snap.state.cases.find((c) => c.id === first) : undefined;
  return !(kase && isPrivate(kase));
}

export async function listProjects(slug: string, companyId: string, query: Query): Promise<ApiV1ProjectList | null> {
  afterOf(query);
  if (!(await companyIdBySlug(slug))) return null;
  const [seed, named, day] = await Promise.all([seedFor(slug), projectDays(companyId), dayOfCompany(companyId)]);
  const nowMs = Date.now();
  const at = (openedDay: number) => nowMs + (openedDay - day) * DAY_MS;
  const spans = named.map((p) => ({ id: p.id, from: at(p.from), to: at(p.to) }));
  // The seed's own projects: the ones it lists and the ones a yes in its history opens.
  const seedIds = reduce(seed, { events: [], day }).projects.map((p) => p.id);
  return pageFrom(slug, companyId, seed, query, nowMs, spans, seedIds, (snap, ids) =>
    snap.state.projects.filter((p) => ids.has(p.id) && projectVisible(snap, p.sources)).map((p) => ({ id: p.id, at: at(p.openedDay), data: projectRefOf(p, snap.ctx) })));
}

export async function getProject(slug: string, companyId: string, id: string): Promise<ApiV1Project | null> {
  const snap = await snapshotOf(slug, companyId, [id]);
  const p = snap?.state.projects.find((x) => x.id === id);
  if (!snap || !p || !projectVisible(snap, p.sources)) return null;
  return { data: projectRefOf(p, snap.ctx) };
}

/** The org chart; the caller's token already proved the company exists. */
export async function getOrg(companyId: string): Promise<ApiV1Org> {
  return orgOf(await loadKnowledge(companyId), companyId);
}
