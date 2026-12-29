// Reading and appending the event log. The only place the app writes history.
import type { CaseEventType, EventLog } from "@/features/cases/events";
import { logFromRows, type NewEventRow } from "@/features/cases/persist";
import { dateOfWorkday, workdayOf } from "@/features/clock/calendar";
import { DEFAULT_CALENDAR, type CalendarSpec } from "@/features/clock/types";
import { calendarIn, loadCalendar } from "./calendar";
import { getDb } from "./client";
import { isUniqueClash } from "./unique";
import { companyBySlug } from "./companies";
import type { Tx } from "./integrations";
import { EVENT_SELECT, walkLog, type WalkSeed } from "./log-walk";
import { refreshViews } from "./projections/refresh";
import { relabelRows } from "./pseudonymise";

/**
 * The company's day now: a demo company keeps its simulated counter, any other stage counts
 * working days of its calendar.
 */
export function companyDay(company: { stage: string; demoDay: number }, cal: CalendarSpec, now: Date): number {
  return company.stage === "demo" ? company.demoDay : workdayOf(now, cal);
}

/** The date of a company's working day, ISO. A demo company counts simulated days, so it has none. */
export function dateOfCompanyDay(company: { stage: string }, cal: CalendarSpec, day: number): string | null {
  if (company.stage === "demo" || !Number.isInteger(day) || day < 1) return null;
  try {
    return dateOfWorkday(day, cal);
  } catch {
    return null; // a calendar without working days
  }
}

/** The company's day now, read fresh. */
export async function dayOfCompany(companyId: string, now: Date = new Date()): Promise<number> {
  const company = await getDb().company.findUniqueOrThrow({ where: { id: companyId }, select: { stage: true, demoDay: true } });
  return company.stage === "demo" ? company.demoDay : companyDay(company, await loadCalendar(companyId), now);
}

/** Every event for one company, plus its clock (demoDay, or today's working-day number). `unread`: types the caller does without. */
export async function loadLog(companyId: string, now: Date = new Date(), unread: readonly CaseEventType[] = []): Promise<EventLog> {
  const day = await dayOfCompany(companyId, now);
  const rows = await getDb().caseEvent.findMany({
    where: { companyId, ...(unread.length > 0 ? { type: { notIn: [...unread] } } : {}) },
    orderBy: { seq: "asc" },
    select: EVENT_SELECT,
  });
  return logFromRows(await relabelRows(companyId, rows), day);
}

/**
 * The part of the log that decides these targets (cases, ideas, projects), plus every event with no target. Reduced
 * with the company's seed it gives the same state for each target as the whole log does - the rule appendEventAction
 * checks a new event against - at the cost of the target's own events instead of the company's history. One field
 * differs: a project's `number` counts the company's projects in opening order, so here it counts only the ones loaded.
 * It is a label; no rule reads it, and a caller that shows it takes it from projectNumbers (project-numbers.ts).
 * Which events those are: walkLog (log-walk.ts). `unread`: types the caller does without.
 */
export async function loadLogAround(
  companyId: string,
  seed: WalkSeed,
  targets: readonly (string | null | undefined)[],
  now: Date = new Date(),
  unread: readonly CaseEventType[] = [],
): Promise<EventLog> {
  const day = await dayOfCompany(companyId, now);
  const rows = await walkLog(getDb(), companyId, seed, targets, unread);
  return logFromRows(await relabelRows(companyId, rows), day);
}

/** Load a company's log by slug, resolving its clock in the same trip. */
export async function loadLogForSlug(slug: string, now: Date = new Date(), unread: readonly CaseEventType[] = []): Promise<EventLog | null> {
  const company = await companyBySlug(slug, { id: true });
  if (!company) return null;
  return loadLog(company.id, now, unread);
}

/** `take` raises of the company after the first `skip`, the last day first and each day's in log order: which case, and when. */
export async function raisesPage(companyId: string, skip: number, take: number): Promise<{ targetId: string; day: number }[]> {
  const rows = await getDb().caseEvent.findMany({
    where: { companyId, type: "case.raised", targetId: { not: null } },
    orderBy: [{ day: "desc" }, { seq: "asc" }],
    skip,
    take,
    select: { targetId: true, day: true },
  });
  return rows.flatMap((r) => (r.targetId === null ? [] : [{ targetId: r.targetId, day: r.day }]));
}

/** Up to `limit` events of the company after the sequence number `since`, oldest first: the public events API. */
export function eventsAfter(companyId: string, since: number, limit: number) {
  return getDb().caseEvent.findMany({
    where: { companyId, seq: { gt: since } },
    orderBy: { seq: "asc" },
    take: limit,
    select: {
      id: true, seq: true, day: true, ts: true,
      type: true, actor: true, actorUserId: true, targetId: true, payload: true,
    },
  });
}

/** The sequence number of the company's newest event; 0 without one. */
export async function newestSeq(companyId: string): Promise<number> {
  return (await getDb().caseEvent.aggregate({ where: { companyId }, _max: { seq: true } }))._max.seq ?? 0;
}

/** Has this company already stored an event under this integration idempotency key? */
export async function hasIdemKey(companyId: string, idemKey: string): Promise<boolean> {
  const row = await getDb().caseEvent.findUnique({
    where: { companyId_idemKey: { companyId, idemKey } },
    select: { id: true },
  });
  return row !== null;
}

export type AppendResult = { ok: true; duplicate: boolean } | { ok: false; error: string };

/**
 * Append one event.
 *
 * The row's `day` is the company's clock (companyDay) BEFORE this event, matching appendEvent() in
 * features/cases/events.ts - a day.advanced event carries the day it left, not the one it
 * arrived at. Both the insert and the clock move happen in one transaction.
 *
 * The id is minted by the caller, so a retried action collides on the primary key instead of
 * writing a second row. That collision is reported as `duplicate`, not as an error.
 *
 * `along`: a write that must land with the event or not at all (the idea draft a raise publishes).
 * It runs in the same transaction; when it throws, neither is kept and its message is the error.
 */
export async function appendEventRow(
  companyId: string,
  event: NewEventRow,
  opts: { actorUserId?: string | null; source?: string; idemKey?: string | null; now?: Date; along?: (tx: Tx) => Promise<void> } = {},
): Promise<AppendResult> {
  const db = getDb();
  try {
    await db.$transaction(async (tx) => {
      const company = await tx.company.findUniqueOrThrow({
        where: { id: companyId },
        select: { stage: true, demoDay: true },
      });
      // Through `tx`: a read of its own would wait for a second connection, and as many writes at once as the pool has
      // connections would then wait for each other until they time out.
      const cal = company.stage === "demo" ? DEFAULT_CALENDAR : await calendarIn(tx, companyId);
      await tx.caseEvent.create({
        data: {
          id: event.id,
          companyId,
          day: companyDay(company, cal, opts.now ?? new Date()),
          type: event.type,
          actor: event.actor,
          actorUserId: opts.actorUserId ?? null,
          targetId: event.targetId,
          payload: event.payload as object,
          source: opts.source ?? "app",
          idemKey: opts.idemKey ?? null,
        },
      });
      if (event.type === "day.advanced") {
        const by = typeof event.payload.by === "number" ? event.payload.by : 1;
        await tx.company.update({ where: { id: companyId }, data: { demoDay: { increment: by } } });
      }
      if (opts.along) await opts.along(tx);
    });
  } catch (err) {
    if (isUniqueClash(err)) return { ok: true, duplicate: true };
    return { ok: false, error: err instanceof Error ? err.message : "could not save" };
  }
  // After the commit: a projection error never fails the append (refresh.ts tries again).
  if (event.targetId !== null) await refreshViews(companyId, [event.targetId], opts.now);
  return { ok: true, duplicate: false };
}

/** Reset a company to its seed: drop what happened, put the clock back to today. */
export async function resetCompanyLog(companyId: string): Promise<number> {
  const db = getDb();
  const { count } = await db.caseEvent.deleteMany({ where: { companyId } });
  await db.company.update({ where: { id: companyId }, data: { demoDay: 0 } });
  return count;
}

/** Drop everything about the given targets - the dev panel's "delete added cases". */
export async function deleteEventsForTargets(companyId: string, targetIds: string[]): Promise<number> {
  if (targetIds.length === 0) return 0;
  const { count } = await getDb().caseEvent.deleteMany({
    where: { companyId, targetId: { in: targetIds } },
  });
  return count;
}
