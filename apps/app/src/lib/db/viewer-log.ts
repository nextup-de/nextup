// What leaves the server for one browser: the events of the cases the viewer may open
// inside the window, of the projects those cases opened or joined, every idea.* event and every event
// with no target. The reducer runs on this smaller log unchanged - an absent case is simply not there.
import { cache } from "react";
import type { Role } from "@/config/roles";
import { meFor, type SeatRow } from "@/features/auth/identity";
import { mayReceive } from "@/features/cases/between-two";
import type { EventLog, EventPayload } from "@/features/cases/events";
import { logFromRows, projectIdOf, type EventRow } from "@/features/cases/persist";
import { reduce, type ReducedCase } from "@/features/cases/reducer";
import { canOpen, membersForViewer, unitsOf, viewerKeys, type VisMember } from "@/features/cases/visibility";
import type { ReducedProject } from "@/features/projects/types";
import { approverOfDraft, confirmsDraftBaseline, isHeldDraft, mayReadDraft } from "@/features/projects/views";
import { isPrivateIdea } from "@/features/cases/visibility";
import type { Seed, SeedCase } from "@/features/company/types";
import type { SeedProject } from "@/features/projects/types";
import { loadCalendar } from "./calendar";
import { getDb } from "./client";
import { memo } from "./company-memo";
import { companySeed } from "./companies";
import { companyDay, loadLogAround } from "./events";
import { loadSeats as readSeats } from "./holders";
import { loadKnowledge as readKnowledge, loadMembers as readMembers } from "./knowledge";
import { namedProject } from "./log-walk";
import { rebuildProjections } from "./projections/case-view";
import { caseView, visibleCaseIds, windowAmong, type CaseWindow } from "./projections/readers";
import { relabelRows } from "./pseudonymise";

/** The window: open cases, and closed ones whose last day is within this many working days. */
const WINDOW_DAYS = 90;
/** At most this many cases (the newest by lastDay) are shipped. */
const WINDOW_CASES = 500;

const SELECT = { id: true, seq: true, day: true, ts: true, type: true, actor: true, actorUserId: true, targetId: true, payload: true, source: true } as const;

// One request asks for the seats, the knowledge and the members several times (the shell's log, its people
// without a seat, then the page's mayOpen); within one request they are read once. Outside a request, as in
// the tests, `cache` does not remember, so a write is seen at once.
const loadSeats = cache(readSeats);
const loadKnowledge = cache(readKnowledge);
const loadMembers = cache(readMembers);

export type LogViewer = { userId: string; role: Role };

/** The log a browser gets, with the ids it was cut to. */
export type ViewerLog = { log: EventLog; caseIds: string[]; projectIds: string[] };

/** The keys this viewer opens cases with. */
export async function keysOf(companyId: string, viewer: LogViewer): Promise<string[]> {
  const [seats, knowledge, members] = await Promise.all([loadSeats(companyId), loadKnowledge(companyId), loadMembers(companyId)]);
  const me = meFor(viewer.userId, seats);
  return viewerKeys(me, viewer.role, unitsOf(me, { roles: knowledge.roles, members }));
}

/** The people without a seat this viewer's browser needs, so its lists agree with the server. */
export async function membersOfViewer(companyId: string, userId: string): Promise<VisMember[]> {
  const [seats, knowledge, members] = await Promise.all([loadSeats(companyId), loadKnowledge(companyId), loadMembers(companyId)]);
  return membersForViewer(members, meFor(userId, seats), knowledge);
}

/** The company's seed as the pages see it. */
function seedOf(companyId: string): Promise<Seed> {
  return memo("viewer-seed", companyId, async () => {
    const row = await getDb().company.findUniqueOrThrow({ where: { id: companyId }, select: { id: true, seedJson: true, stage: true } });
    return companySeed(row);
  });
}

/**
 * The events of these cases and of the projects they opened or joined, in seq order, without other people's conversations; `shared` adds
 * the idea.* and untargeted ones.
 */
async function eventsOf(
  companyId: string, viewer: LogViewer, caseIds: string[], seed: Seed, shared: boolean,
): Promise<{ rows: EventRow[]; projectIds: string[] }> {
  const db = getDb();
  const where = shared
    ? { companyId, OR: [{ targetId: { in: caseIds } }, { targetId: null }, { type: { startsWith: "idea." } }] }
    : { companyId, targetId: { in: caseIds } };
  const own: EventRow[] = await db.caseEvent.findMany({ where, orderBy: { seq: "asc" }, select: SELECT });
  const seedIds = (seed.projects ?? []).filter((p) => (p.sources ?? []).some((c) => caseIds.includes(c))).map((p) => p.id);
  const projectIds = [...new Set([...own.flatMap((r) => namedProject(r) ?? []), ...seedIds])].filter((p) => !caseIds.includes(p));
  const more: EventRow[] = projectIds.length === 0 ? [] : await db.caseEvent.findMany({ where: { companyId, targetId: { in: projectIds } }, select: SELECT });
  const seen = new Set(own.map((r) => r.id));
  const rows = [...own, ...more.filter((r) => !seen.has(r.id))].filter((r) => mayReceive(r, viewer.userId)).sort((a, b) => a.seq - b.seq);
  return { rows: [...await relabelRows(companyId, rows)], projectIds };
}

/** What a viewer who may open a draft's case but not read the draft keeps of the draft's own events: who leads it and when it should start. No reasons. */
const DRAFT_SUMMARY: Record<string, readonly string[]> = {
  "project.handed": ["to", "toUserId"],
  "project.lead.answered": ["take", "lapsed", "askId"],
  "project.start.moved": ["dueDay"],
  "project.stopped": [], // that it was stopped, and no more: the reason stays with the people on it
};
/** ... and the raiser of the case, not on the draft, also keeps what the lead wrote down of the goal, and why it was stopped (the mail tells them too). */
const RAISER_SUMMARY: Record<string, readonly string[]> = {
  ...DRAFT_SUMMARY, "project.goal": ["goal", "doneWhen", "doneBy", "brief"], "project.stopped": ["why"],
};

const pick = (payload: unknown, keys: readonly string[]): EventPayload => {
  const from = (payload ?? {}) as Record<string, unknown>;
  return Object.fromEntries(keys.filter((k) => from[k] !== undefined).map((k) => [k, from[k]])) as EventPayload;
};

/**
 * The person who holds the seat a late draft was given to reads it like the people on it, while that escalation is live:
 * they keep, hand on or stop it, which they cannot do blind. By seat and user id, never by name.
 */
function holdsDraftEscalation(p: ReducedProject, viewer: LogViewer, seats: readonly SeatRow[]): boolean {
  const up = p.escalated;
  if (up === null || up.what !== "draft" || !up.live || up.toSeatId === null) return false;
  return seats.some((s) => s.id === up.toSeatId && s.userId === viewer.userId);
}

/**
 * The boundary of a draft: a viewer who may open the idea but is not on the draft does not receive the
 * draft's steps, invitations, comments or any other event of it, only the summary events above. The reducer then rebuilds
 * a draft that visibleProjectsFor hides and the case page describes as "being set up". Pure over the rows; the case
 * events themselves are untouched, so a project that has started (also one stopped later), and every legacy project, passes unchanged.
 */
async function cutDrafts(companyId: string, viewer: LogViewer, rows: EventRow[], seed: Seed, day: number): Promise<EventRow[]> {
  // A draft opens with a yes that carries `draft: true`, or with a provisional yes, whose project is the one it names or p_<its event id>.
  const drafts = new Set(rows.flatMap((r) => {
    const pl = r.payload as EventPayload | null;
    if (r.type === "case.decided" && pl?.draft === true) return projectIdOf(r.payload) ?? [];
    if (r.type === "case.provisional" && pl?.supplement !== true) return projectIdOf(r.payload) ?? `p_${r.id}`;
    return [];
  }));
  if (drafts.size === 0) return rows;
  const seats = await loadSeats(companyId);
  const state = reduce({ ...seed, seats }, logFromRows(rows, day));
  const me = meFor(viewer.userId, seats);
  const cut = new Map<string, readonly string[]>();
  for (const p of state.projects) {
    if (!drafts.has(p.id) || !isHeldDraft(p)) continue;
    const cases = state.cases.filter((c) => p.sources.includes(c.id));
    if (mayReadDraft(p, viewer, cases.some(isPrivateIdea), approverOfDraft(cases, { role: viewer.role, userId: viewer.userId, me }, state), confirmsDraftBaseline(p, { role: viewer.role, userId: viewer.userId, me }, state)) || holdsDraftEscalation(p, viewer, seats)) continue;
    cut.set(p.id, cases.some((c) => c.fromUserId === viewer.userId) ? Object.keys(RAISER_SUMMARY) : Object.keys(DRAFT_SUMMARY));
  }
  // The desk's line to the raiser is for the raiser and the people on the draft, not for everyone who may read the case.
  const noteHeld = (r: EventRow): boolean => {
    const pl = r.payload as EventPayload | null;
    if ((r.type !== "case.decided" && r.type !== "case.provisional") || (r.type === "case.decided" && pl?.draft !== true) || pl?.raiserNote === undefined) return true;
    const p = state.projects.find((x) => projectIdOf(r.payload) === x.id || x.id === `p_${r.id}`);
    const cases = state.cases.filter((c) => c.id === r.targetId);
    if (cases.some((c) => c.fromUserId === viewer.userId)) return true;
    return p !== undefined && (mayReadDraft(p, viewer, cases.some(isPrivateIdea), approverOfDraft(cases, { role: viewer.role, userId: viewer.userId, me }, state), confirmsDraftBaseline(p, { role: viewer.role, userId: viewer.userId, me }, state)) || holdsDraftEscalation(p, viewer, seats));
  };
  const stripped = new Set(rows.filter((r) => !noteHeld(r)).map((r) => r.id));
  if (cut.size === 0 && stripped.size === 0) return rows;
  return rows.flatMap((r) => {
    if (stripped.has(r.id)) {
      const rest = Object.entries((r.payload ?? {}) as Record<string, unknown>).filter(([k]) => k !== "raiserNote");
      return [{ ...r, payload: Object.fromEntries(rest) as EventPayload }];
    }
    const keep = r.targetId === null ? undefined : cut.get(r.targetId);
    if (keep === undefined) return [r];
    if (!keep.includes(r.type)) return [];
    return [{ ...r, payload: pick(r.payload, (keep.includes("project.goal") ? RAISER_SUMMARY : DRAFT_SUMMARY)[r.type]) }];
  });
}

/**
 * The edges between cases: the case a raise follows or looked like, the case a merge closed into and its note, the
 * case a link names. A viewer's log keeps an edge only when the viewer may open the case at its far end: a person who may open A but not B
 * must not receive B's id, nor the desk's note about it, and opening A never grants B (a follow, a merge or a link widens nobody's access).
 * The reducer builds the other side (followedBy, mergedIn, links) from the events it is given, so an edge from a case the viewer cannot
 * open is not in the log at all. Pure over the rows: `visible` holds the ids the viewer may open.
 */
function cutRelations(rows: EventRow[], visible: ReadonlySet<string>): EventRow[] {
  const shown = (id: unknown): boolean => typeof id === "string" && visible.has(id);
  return rows.flatMap((r): EventRow[] => {
    const pl = (r.payload ?? {}) as EventPayload;
    if (r.type === "case.raised") {
      const proposal = pl.proposal;
      const hidden = (pl.follows !== undefined && !shown(pl.follows)) || (proposal !== undefined && ((proposal.sameAs != null && !shown(proposal.sameAs)) || (proposal.related ?? []).some((id) => !shown(id))));
      if (!hidden) return [r];
      const next: EventPayload = { ...pl };
      if (pl.follows !== undefined && !shown(pl.follows)) delete next.follows;
      if (proposal !== undefined) {
        const { sameAs, related, ...route } = proposal;
        next.proposal = { ...route, ...(sameAs !== undefined ? { sameAs: sameAs === null || shown(sameAs) ? sameAs : null } : {}), ...(related !== undefined ? { related: related.filter(shown) } : {}) };
      }
      return [{ ...r, payload: next }];
    }
    if (r.type === "case.merged" && !shown(pl.into)) {
      // The target and the note about it: what is left is that the desk closed the case as a duplicate.
      const { into, note, ...rest } = pl;
      void into; void note;
      return [{ ...r, payload: rest }];
    }
    if (r.type === "case.linked" && !shown(pl.to)) return [];
    return [r];
  });
}

/** The ids among `ids` this viewer may open, by the CaseView rows of this company only (a foreign or unknown id is never among them). */
async function openableAmong(companyId: string, viewer: LogViewer, ids: readonly string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const mine = new Set(await keysOf(companyId, viewer));
  const rows = await getDb().caseView.findMany({ where: { companyId, caseId: { in: [...ids] } }, select: { caseId: true, accessKeys: true } });
  return new Set(rows.filter((r) => r.accessKeys.some((k) => mine.has(k))).map((r) => r.caseId));
}

/** Every case id the relation fields of these rows name. */
function relationTargets(rows: readonly EventRow[]): string[] {
  const out = new Set<string>();
  for (const r of rows) {
    const pl = (r.payload ?? {}) as EventPayload;
    if (r.type === "case.raised") {
      for (const id of [pl.follows, pl.proposal?.sameAs, ...(pl.proposal?.related ?? [])]) if (typeof id === "string") out.add(id);
    } else if (r.type === "case.merged" && typeof pl.into === "string") out.add(pl.into);
    else if (r.type === "case.linked" && typeof pl.to === "string") out.add(pl.to);
  }
  return [...out];
}

/** The rows with every relation edge cut to the cases the viewer may open; `known` are ids already known to be openable. */
async function withRelationsCut(companyId: string, viewer: LogViewer, rows: EventRow[], known: ReadonlySet<string>): Promise<EventRow[]> {
  const unknown = relationTargets(rows).filter((id) => !known.has(id));
  const visible = new Set([...known, ...(await openableAmong(companyId, viewer, unknown))]);
  return cutRelations(rows, visible);
}

type Stage = { stage: string; demoDay: number };
const stageOf = (companyId: string): Promise<Stage> =>
  memo("stage", companyId, () => getDb().company.findUniqueOrThrow({ where: { id: companyId }, select: { stage: true, demoDay: true } }));
/** The company's day, by what is kept of it. */
async function dayOf(companyId: string, now: Date): Promise<number> {
  const company = await stageOf(companyId);
  return company.stage === "demo" ? company.demoDay : companyDay(company, await loadCalendar(companyId), now);
}
const windowOn = (day: number): CaseWindow => ({ sinceDay: day - WINDOW_DAYS, limit: WINDOW_CASES });

/** What leaves the server of these cases: their events, those of their projects and those everybody gets, cut to what this viewer may read. */
async function sentOf(companyId: string, viewer: LogViewer, caseIds: string[], seed: Seed, day: number): Promise<{ rows: EventRow[]; projectIds: string[] }> {
  const { rows, projectIds } = await eventsOf(companyId, viewer, caseIds, seed, true);
  return { rows: await withRelationsCut(companyId, viewer, await cutDrafts(companyId, viewer, rows, seed, day), new Set(caseIds)), projectIds };
}

/** One build of a company's rows at a time in this process, whoever asks. */
const building = new Map<string, Promise<unknown>>();

/**
 * A company with cases but without a single CaseView row (imported, restored, or its first rows failed): they are built before
 * anybody is answered. When that fails the error goes to the caller: nobody gets the log uncut.
 */
async function withRows(companyId: string, seed: Seed, now: Date): Promise<void> {
  const db = getDb();
  if ((await db.caseView.count({ where: { companyId } })) > 0) return;
  if (seed.cases.length === 0 && (await db.caseEvent.findFirst({ where: { companyId, type: "case.raised" }, select: { id: true } })) === null) return;
  const run = building.get(companyId) ?? rebuildProjections(companyId, now).finally(() => building.delete(companyId));
  building.set(companyId, run);
  await run;
}

/** The log for one viewer. A caller that already holds the company seed passes it, so the structure is not read twice in one request. */
export async function loadLogFor(companyId: string, viewer: LogViewer, now: Date = new Date(), seed?: Seed): Promise<ViewerLog> {
  const known = seed ?? (await seedOf(companyId));
  const [day, keys] = await Promise.all([dayOf(companyId, now), keysOf(companyId, viewer), withRows(companyId, known, now)]);
  const caseIds = await visibleCaseIds(companyId, keys, windowOn(day));
  const { rows, projectIds } = await sentOf(companyId, viewer, caseIds, known, day);
  return { log: logFromRows(rows, day), caseIds, projectIds };
}

export type LogPart = {
  log: EventLog; projectIds: string[];
  /** Of the cases asked for: those the viewer may open, and those in their log; `full`: as many cases are in it as fit. */
  openable: string[]; shipped: string[]; full: boolean;
  /** Event id -> its place in the company's log. */
  seqs: Map<string, number>;
};

/**
 * The part of loadLogFor's log that hangs on these cases and projects (all that belong together, as loadLogAround finds them), and the events
 * everybody gets. Every step is the one the whole log takes, and none of them looks from one case to another that is not among `ids`; whether the
 * viewer may open the far end of a relation is asked of its row. Null: a company without CaseView rows.
 */
export async function loadPartFor(companyId: string, viewer: LogViewer, ids: readonly string[], seed: Seed, now: Date = new Date()): Promise<LogPart | null> {
  const [rowsThere, day, keys] = await Promise.all([getDb().caseView.count({ where: { companyId } }), dayOf(companyId, now), keysOf(companyId, viewer)]);
  if (rowsThere === 0) return null;
  const { openable, shipped, full } = await windowAmong(companyId, keys, windowOn(day), ids);
  const { rows, projectIds } = await sentOf(companyId, viewer, shipped, seed, day);
  return { log: logFromRows(rows, day), projectIds, openable, shipped, full, seqs: new Map(rows.map((r) => [r.id, r.seq])) };
}

/**
 * loadLogFor for a caller that asks about one case or project: what hangs together with it (loadLogAround finds that), cut by the same steps. The
 * ids are those among it, so `target` is listed exactly when loadLogFor lists it. tests/db/files-access-part.test.ts compares the two.
 */
export async function loadLogOn(companyId: string, viewer: LogViewer, target: string, now: Date = new Date(), seed?: Seed): Promise<ViewerLog> {
  const full = seed ?? (await seedOf(companyId));
  const around = await loadLogAround(companyId, full, [target], now);
  const ids = [...new Set([target, ...around.events.flatMap((e) => e.target ?? [])])];
  const part = await loadPartFor(companyId, viewer, ids, full, now);
  return part ? { log: part.log, caseIds: part.shipped, projectIds: part.projectIds } : loadLogFor(companyId, viewer, now, full);
}

/** The seed with only these cases and projects; everything else in it stays. */
export function seedForViewer(seed: Seed, caseIds: readonly string[], projectIds: readonly string[]): Seed {
  const cases = new Set(caseIds);
  const projects = new Set(projectIds);
  return {
    ...seed,
    cases: seed.cases.filter((c) => cases.has(c.id)),
    projects: seed.projects?.filter((p) => projects.has(p.id) || (p.sources ?? []).some((s) => cases.has(s))),
  };
}

export type LoadedCase = { events: EventRow[]; seedCase: SeedCase | null; seedProjects: SeedProject[] };

/** One case for a viewer who may open it: its events (and its projects'), and its seed row; null when the viewer may not open it. */
export async function loadCaseFor(companyId: string, viewer: LogViewer, caseId: string): Promise<LoadedCase | null> {
  const row = await caseView(companyId, caseId);
  if (!row) return null;
  const mine = new Set(await keysOf(companyId, viewer));
  if (!row.accessKeys.some((k) => mine.has(k))) return null;
  const seed = await seedOf(companyId);
  const { rows, projectIds } = await eventsOf(companyId, viewer, [caseId], seed, false);
  const day = await dayOf(companyId, new Date());
  return {
    events: await withRelationsCut(companyId, viewer, await cutDrafts(companyId, viewer, rows, seed, day), new Set([caseId])),
    seedCase: seed.cases.find((c) => c.id === caseId) ?? null,
    seedProjects: (seed.projects ?? []).filter((p) => projectIds.includes(p.id)),
  };
}

/** The rule itself for a caller holding the whole state, so it holds before the first projection too (no CaseView rows). */
export async function caseFilterFor(companyId: string, viewer: LogViewer, projects: ReducedProject[]): Promise<(c: ReducedCase) => boolean> {
  const [seats, knowledge, members] = await Promise.all([loadSeats(companyId), loadKnowledge(companyId), loadMembers(companyId)]);
  const me = meFor(viewer.userId, seats);
  const ctx = { seats, roles: knowledge.roles, projects, members };
  const who = { me, role: viewer.role, unitIds: unitsOf(me, ctx) };
  return (c) => canOpen(c, who, ctx);
}

/** May this viewer open this case? A case without a row (not projected) is judged by the rule itself, from its events; null: no such case. */
export async function mayOpen(companyId: string, viewer: LogViewer, caseId: string): Promise<boolean | null> {
  const row = await caseView(companyId, caseId);
  if (!row) return mayOpenUnprojected(companyId, viewer, caseId);
  const mine = new Set(await keysOf(companyId, viewer));
  return row.accessKeys.some((k) => mine.has(k));
}

async function mayOpenUnprojected(companyId: string, viewer: LogViewer, caseId: string): Promise<boolean | null> {
  const seed = await seedOf(companyId);
  const state = reduce(seed, await loadLogAround(companyId, seed, [caseId]));
  const kase = state.cases.find((c) => c.id === caseId);
  return kase ? (await caseFilterFor(companyId, viewer, state.projects))(kase) : null;
}
