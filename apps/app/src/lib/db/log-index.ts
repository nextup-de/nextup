// When things could have happened, without their events: one small row per case or project, counted by the database.
// The v1 lists pick a page from these and then reduce only the page's own events (server/api/read.ts).
import { getDb } from "./client";

/** The first and the last time (ms), or the first and the last company day, an event of the kind has for this id. */
export type Span = { id: string; from: number; to: number };

/** The last time a Date can hold; a cursor may carry any number. */
const MAX_MS = 8.64e15;

/** Per target, when events of `type` were written; with `until`, only the ones up to then count. */
export async function targetTimes(companyId: string, type: "case.raised" | "case.decided", until: number | null): Promise<Span[]> {
  const groups = await getDb().caseEvent.groupBy({
    by: ["targetId"],
    where: { companyId, type, targetId: { not: null }, ...(until === null || Math.abs(until) > MAX_MS ? {} : { ts: { lte: new Date(until) } }) },
    _min: { ts: true }, _max: { ts: true },
  });
  return groups.flatMap((g) => (g.targetId !== null && g._min.ts && g._max.ts ? [{ id: g.targetId, from: g._min.ts.getTime(), to: g._max.ts.getTime() }] : []));
}

/** Per project a yes or a provisional yes names (p_<event id> when a provisional one names none), the days of those events. */
export function projectDays(companyId: string): Promise<Span[]> {
  return getDb().$queryRaw<Span[]>`
    SELECT * FROM (
      SELECT COALESCE(NULLIF("payload"->>'projectId', ''), CASE WHEN "type" = 'case.provisional' THEN 'p_' || "id" END) AS "id",
        MIN("day") AS "from", MAX("day") AS "to"
      FROM "CaseEvent" WHERE "companyId" = ${companyId} AND "type" IN ('case.decided', 'case.provisional')
      GROUP BY 1
    ) named WHERE "id" IS NOT NULL`;
}
