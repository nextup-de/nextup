// The CaseView read model: one row per case, with the access keys that open it.
// Built from the same reducer the pages use, so a row can never disagree with it; rebuildProjections
// recomputes every row (org changes, a new rule, a bug fix), projectCases keeps single rows current.
// Every query names the company at the top level.
import type { EventPayload } from "@/features/cases/events";
import { logFromRows } from "@/features/cases/persist";
import { reduce, type ReducedCase } from "@/features/cases/reducer";
import { accessKeys, type VisCtx } from "@/features/cases/visibility";
import { workdayOf } from "@/features/clock/calendar";
import { userByLabel, type LabelUser } from "@/features/company/by-label";
import type { Seed } from "@/features/company/types";
import { getDb } from "../client";
import { companySeed } from "../companies";
import { loadKnowledge, loadMembers } from "../knowledge";
import type { Tx } from "../integrations";
import { namedProject } from "../log-walk";
import { byId, readAll } from "../paged";

type Row = { id: string; seq: number; day: number; ts: Date; type: string; actor: string; actorUserId: string | null; targetId: string | null; payload: unknown };

const SELECT = { id: true, seq: true, day: true, ts: true, type: true, actor: true, actorUserId: true, targetId: true, payload: true } as const;
const CHUNK = 200;
/** The events that count as the desk's first answer: it asked, answered, handed over or decided. */
const ANSWER_TYPES = new Set(["case.asked", "case.answered", "case.handed", "case.decided"]);

type Base = { seed: Seed; ctx: VisCtx; day: number };

/**
 * What every projection needs: the company's reduce seed, its seats and roles, and today. Each table is read once: the seed has
 * the seats and the calendar.
 */
async function loadBase(companyId: string, now: Date): Promise<Base> {
  const db = getDb();
  const [company, knowledge] = await Promise.all([
    db.company.findUniqueOrThrow({ where: { id: companyId }, select: { id: true, seedJson: true, stage: true, demoDay: true } }),
    loadKnowledge(companyId),
  ]);
  const [seed, members] = await Promise.all([companySeed(company, knowledge), loadMembers(companyId, knowledge)]);
  const seats = seed.seats ?? [];
  const day = seed.clock?.mode === "workdays" ? workdayOf(now, seed.clock.calendar) : company.demoDay;
  const roles = knowledge.roles.map((r) => ({ id: r.id, orgUnitId: r.orgUnitId, reportsToId: r.reportsToId }));
  return { seed: { ...seed, seats }, ctx: { seats, roles, projects: [], members, approvals: seed.approvals }, day };
}

type CaseViewData = {
  kind: string; status: string; open: boolean; routeId: string | null; assigneeSeatId: string | null; assigneeRoleId: string | null;
  escalatedRoleId: string | null; fromUserId: string | null; dueDay: number; firstAnswerDay: number | null; lastDay: number; lastSeq: number; accessKeys: string[];
};

type ViewRow = { caseId: string; data: CaseViewData };

/** The day of the last thing that happened to the case (its raising when nothing else did). */
function lastDayOf(c: ReducedCase): number {
  return c.history.reduce((m, e) => Math.max(m, e.day | 0), c.raisedDay);
}

/** The day of the first answer, question, hand-over or decision, or null while none. */
function firstAnswerDayOf(c: ReducedCase): number | null {
  const e = c.history.find((x) => ANSWER_TYPES.has(x.type));
  return e ? e.day | 0 : null;
}

/** One case as its row. */
function rowOf(c: ReducedCase, ctx: VisCtx, lastSeq: number): CaseViewData {
  return {
    kind: c.kind, status: c.status, open: c.open, routeId: c.routeId, assigneeSeatId: c.assigneeSeatId, assigneeRoleId: c.assigneeRoleId,
    escalatedRoleId: c.escalated?.toRoleId ?? null, fromUserId: c.fromUserId, dueDay: c.dueDay, firstAnswerDay: firstAnswerDayOf(c),
    lastDay: lastDayOf(c), lastSeq, accessKeys: accessKeys(c, ctx),
  };
}

const upsertRow = (db: Pick<Tx, "caseView">, companyId: string, { caseId, data }: ViewRow) =>
  db.caseView.upsert({ where: { companyId_caseId: { companyId, caseId } }, create: { companyId, caseId, ...data }, update: data });

async function writeRows(companyId: string, rows: ViewRow[]): Promise<void> {
  const db = getDb();
  for (let i = 0; i < rows.length; i += CHUNK) {
    await db.$transaction(
      rows.slice(i, i + CHUNK).map((row) => upsertRow(db, companyId, row)),
    );
  }
}

/** The last event of each target among these rows, which are in log order. */
function lastSeqs(rows: readonly Row[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) if (r.targetId !== null) out.set(r.targetId, r.seq);
  return out;
}

/**
 * Bring the rows of these cases up to date: reduce the company's seed with only their events (and the
 * events of the projects they opened or joined, and the null-target ones), then upsert each row.
 * A project id stands for the cases that opened or joined it. An id that is no case gets no row.
 * The events are read under a lock per case and written before it is given back, so of two calls at once the later one has
 * seen everything the earlier one saw: a row never goes back to an older answer to who may open its case.
 */
export async function projectCases(companyId: string, caseIds: string[], now: Date = new Date()): Promise<void> {
  const ids = [...new Set(caseIds)];
  if (ids.length === 0) return;
  const db = getDb();
  const base = await loadBase(companyId, now);

  // A project id in the list means the cases that opened or joined it.
  const joined = await db.caseEvent.findMany({
    where: { companyId, type: "case.decided", OR: ids.map((id) => ({ payload: { path: ["projectId"], equals: id } })) },
    select: { targetId: true },
  });
  const seedSources = (base.seed.projects ?? []).filter((p) => ids.includes(p.id)).flatMap((p) => p.sources ?? []);
  const targets = [...new Set([...ids, ...joined.flatMap((j) => (j.targetId === null ? [] : [j.targetId])), ...seedSources])];

  await db.$transaction(async (tx) => {
    // One order for everybody, so two calls never wait for each other. sequential: the order is the point
    for (const id of [...targets].sort()) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"view:" + companyId + ":" + id}::text, 0::bigint))`;
    }
    const own: Row[] = await tx.caseEvent.findMany({
      where: { companyId, OR: [{ targetId: { in: targets } }, { targetId: null }] }, orderBy: { seq: "asc" }, select: SELECT,
    });
    const projectIds = [...new Set(own.flatMap((r) => namedProject(r) ?? []))].filter((p) => !targets.includes(p));
    const more: Row[] = projectIds.length === 0 ? [] : await tx.caseEvent.findMany({ where: { companyId, targetId: { in: projectIds } }, select: SELECT });
    const rows = [...own, ...more].sort((a, b) => a.seq - b.seq);

    const wanted = new Set(targets);
    // sequential: one transaction, one connection
    for (const row of viewRows(base, rows)) if (wanted.has(row.caseId)) await upsertRow(tx, companyId, row);
  }, { timeout: 20_000 });
}

/** Every case of these events as its row. */
function viewRows(base: Base, rows: readonly Row[]): ViewRow[] {
  const state = reduce(base.seed, logFromRows([...rows], base.day));
  const ctx: VisCtx = { ...base.ctx, projects: state.projects };
  const seqs = lastSeqs(rows);
  return state.cases.map((c) => ({ caseId: c.id, data: rowOf(c, ctx, seqs.get(c.id) ?? 0) }));
}

/** Old custom raises carry the audience as labels only; give them user ids once. */
async function backfillAudience(companyId: string, rows: Row[]): Promise<void> {
  const db = getDb();
  const users: LabelUser[] = await db.user.findMany({ where: { companyId }, select: { id: true, name: true, handle: true } });
  for (const r of rows) {
    if (r.type !== "case.raised") continue;
    const p = r.payload as EventPayload | null;
    if (!p || p.visibility !== "custom" || p.seenByUserIds !== undefined || !Array.isArray(p.seenBy)) continue;
    const found = p.seenBy.flatMap((label) => { const id = userByLabel(users, label); return id === null ? [] : [id]; });
    if (found.length === 0) continue;
    const payload = { ...p, seenByUserIds: [...new Set(found)] };
    await db.caseEvent.update({ where: { id: r.id, companyId }, data: { payload: payload as object } });
    r.payload = payload;
  }
}

/** Rebuild every row of the company from its seed and log; rows of cases that are gone are dropped. Returns the case count. */
export async function rebuildProjections(companyId: string, now: Date = new Date()): Promise<number> {
  const db = getDb();
  const base = await loadBase(companyId, now);
  const rows: Row[] = await db.caseEvent.findMany({ where: { companyId }, orderBy: { seq: "asc" }, select: SELECT });
  await backfillAudience(companyId, rows);
  const views = viewRows(base, rows);
  await writeRows(companyId, views);
  await db.caseView.deleteMany({ where: { companyId, caseId: { notIn: views.map((v) => v.caseId) } } });
  return views.length;
}

/**
 * The cases whose row is missing or says something else about who may open them than the log does: a write that failed after
 * its event was stored, or a server that stopped in between. Those rows are written anew; returns their ids.
 */
export async function repairProjections(companyId: string, now: Date = new Date()): Promise<string[]> {
  const db = getDb();
  const base = await loadBase(companyId, now);
  // The rows first: an event that lands in between makes a row look old, and writing it anew does no harm.
  const stored = await readAll((page) => db.caseView.findMany({
    where: { companyId },
    orderBy: { caseId: "asc" },
    select: { caseId: true, lastSeq: true, open: true, accessKeys: true },
    ...page,
  }), (r: { caseId: string }) => ({ companyId_caseId: { companyId, caseId: r.caseId } }));
  const rows: Row[] = await readAll((page) => db.caseEvent.findMany({ where: { companyId }, orderBy: { seq: "asc" }, select: SELECT, ...page }), byId);
  const mark = (r: { lastSeq: number; open: boolean; accessKeys: readonly string[] }) => JSON.stringify([r.lastSeq, r.open, [...r.accessKeys].sort()]);
  const known = new Map(stored.map((r) => [r.caseId, mark(r)]));
  const stale = viewRows(base, rows).filter((v) => known.get(v.caseId) !== mark(v.data)).map((v) => v.caseId);
  // sequential: each part holds its locks only as long as it writes
  for (let i = 0; i < stale.length; i += CHUNK) await projectCases(companyId, stale.slice(i, i + CHUNK), now);
  return stale;
}
