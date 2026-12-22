// One case, one writer at a time: a transaction that takes a per-case advisory lock, reads the case's log inside it, and lets the caller
// write rows that commit together or not at all. Two approvers answering the last step at the same moment are serialized by the lock, so the second one
// reads the first one's answer and its decision before it checks anything. Every query names the company at the top level, so the tenant guard sees it.
import type { CaseEventType, EventLog, EventPayload } from "@/features/cases/events";
import { logFromRows } from "@/features/cases/persist";
import { DEFAULT_CALENDAR } from "@/features/clock/types";
import { loadCalendar } from "./calendar";
import { getDb } from "./client";
import { companyDay } from "./events";
import type { Tx } from "./integrations";
import { walkLog, type WalkSeed } from "./log-walk";
import { projectCases } from "./projections/case-view";

const lockCase = (tx: Tx, companyId: string, id: string) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${companyId + ":" + id}::text, 0::bigint))`;

/** The case's log and everything that decides it (walkLog), read inside the transaction. Labels are not relabelled: nothing here shows them. */
async function loadAround(tx: Tx, companyId: string, seed: WalkSeed, caseId: string, now: Date): Promise<EventLog> {
  const company = await tx.company.findUniqueOrThrow({ where: { id: companyId }, select: { stage: true, demoDay: true } });
  const cal = company.stage === "demo" ? DEFAULT_CALENDAR : await loadCalendar(companyId);
  return logFromRows(await walkLog(tx, companyId, seed, [caseId]), companyDay(company, cal, now));
}

/**
 * Runs `fn` in one transaction under the case's lock: `pg_advisory_xact_lock` on the company and the case, then the case's log, read after the lock was
 * granted. What `fn` writes through insertEventRows is committed with it or, when it throws, not at all. After the commit the case's projection is
 * refreshed, as appendEventRow does; a projection error is logged and never fails the write.
 */
export async function withCaseLock<T>(
  companyId: string, seed: WalkSeed, caseId: string, fn: (tx: Tx, log: EventLog) => Promise<T>, now: Date = new Date(),
): Promise<T> {
  const result = await getDb().$transaction(async (tx) => {
    await lockCase(tx, companyId, caseId);
    return fn(tx, await loadAround(tx, companyId, seed, caseId, now));
  });
  try {
    await projectCases(companyId, [caseId], now);
  } catch (err) {
    console.error("projectCases failed", err);
  }
  return result;
}

/**
 * For an event that was checked against `checked` before its transaction began (appendEventRow's `along`): takes the lock of its
 * targets and, when their log has changed since, asks `refusal` again with the log as it is now. A refusal throws, and the
 * event goes with the transaction. The event itself is in the log already and is left out of what `refusal` sees.
 */
export async function recheckLocked(
  tx: Tx, companyId: string, seed: WalkSeed, event: { id: string; targets: readonly (string | null | undefined)[] }, checked: EventLog, refusal: (log: EventLog) => string | null,
): Promise<void> {
  // One order for everybody, so two events that name the same two targets never wait for each other.
  const ids = [...new Set(event.targets.filter((t): t is string => typeof t === "string" && t !== ""))].sort();
  if (ids.length === 0) return;
  for (const id of ids) await lockCase(tx, companyId, id); // sequential: the order is the point
  const rows = (await walkLog(tx, companyId, seed, ids)).filter((r) => r.id !== event.id);
  const seen = new Set(checked.events.map((e) => e.id));
  if (rows.length === seen.size && rows.every((r) => seen.has(r.id))) return;
  const why = refusal(logFromRows(rows, checked.day));
  if (why !== null) throw new Error(why);
}

/** One event to insert: the id is the caller's (a retry collides on it), `idemKey` makes a second write of the same decision impossible. */
export type NewRow = {
  id: string;
  type: CaseEventType;
  actor: string;
  actorUserId?: string | null;
  targetId: string | null;
  payload: EventPayload;
  source?: string;
  idemKey?: string | null;
};

/** Inserts the rows in order, in the caller's transaction, each with the company's day now (as appendEventRow stamps it). */
export async function insertEventRows(tx: Tx, companyId: string, rows: readonly NewRow[], now: Date = new Date()): Promise<void> {
  const company = await tx.company.findUniqueOrThrow({ where: { id: companyId }, select: { stage: true, demoDay: true } });
  const cal = company.stage === "demo" ? DEFAULT_CALENDAR : await loadCalendar(companyId);
  const day = companyDay(company, cal, now);
  for (const r of rows) {
    await tx.caseEvent.create({
      data: {
        id: r.id, companyId, day, type: r.type, actor: r.actor, actorUserId: r.actorUserId ?? null, targetId: r.targetId,
        payload: r.payload as object, source: r.source ?? "app", idemKey: r.idemKey ?? null,
      },
    });
  }
}
