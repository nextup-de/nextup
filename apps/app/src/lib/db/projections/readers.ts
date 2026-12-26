// Readers over the CaseView rows. Each answers for the one company it is asked about:
// every query names the companyId, and the key overlap goes through $queryRaw with parameters only.
import { getDb } from "../client";

export type CaseViewRow = {
  caseId: string; kind: string; status: string; open: boolean; routeId: string | null; assigneeSeatId: string | null;
  assigneeRoleId: string | null; escalatedRoleId: string | null; fromUserId: string | null; dueDay: number;
  firstAnswerDay: number | null; lastDay: number; lastSeq: number; accessKeys: string[];
};

/** The shipping window: open cases always, closed ones back to `sinceDay`, at most `limit` newest by lastDay. */
export type CaseWindow = { sinceDay: number; limit: number };

const COLUMNS = {
  caseId: true, kind: true, status: true, open: true, routeId: true, assigneeSeatId: true, assigneeRoleId: true,
  escalatedRoleId: true, fromUserId: true, dueDay: true, firstAnswerDay: true, lastDay: true, lastSeq: true, accessKeys: true,
} as const;

/** Of these ids, the cases the viewer may open and those inside the window; `full`: the window holds no more, so one that comes in puts one out. */
export async function windowAmong(
  companyId: string, viewerKeys: string[], window: CaseWindow, ids: readonly string[],
): Promise<{ openable: string[]; shipped: string[]; full: boolean }> {
  const [{ openable, shipped, held }] = await getDb().$queryRaw<{ openable: string[]; shipped: string[]; held: number }[]>`
    WITH "shown" AS (
      SELECT "caseId" FROM "CaseView"
      WHERE "companyId" = ${companyId} AND "accessKeys" && ${viewerKeys}::text[] AND ("open" = true OR "lastDay" >= ${window.sinceDay})
      ORDER BY "lastDay" DESC, "caseId" ASC
      LIMIT ${window.limit}
    )
    SELECT (SELECT count(*)::int FROM "shown") AS "held",
      ARRAY(SELECT "caseId" FROM "shown" WHERE "caseId" = ANY(${[...ids]}::text[])) AS "shipped",
      ARRAY(
        SELECT "caseId" FROM "CaseView" WHERE "companyId" = ${companyId} AND "caseId" = ANY(${[...ids]}::text[]) AND "accessKeys" && ${viewerKeys}::text[]
      ) AS "openable"`;
  return { openable, shipped, full: held >= window.limit };
}

/** One case's row, or null. */
export async function caseView(companyId: string, caseId: string): Promise<CaseViewRow | null> {
  return getDb().caseView.findUnique({ where: { companyId_caseId: { companyId, caseId } }, select: COLUMNS });
}

/** Every open case the viewer may open; null when the company has no rows yet (not projected). */
export async function openCaseIds(companyId: string, viewerKeys: string[]): Promise<string[] | null> {
  const db = getDb();
  if ((await db.caseView.count({ where: { companyId } })) === 0) return null;
  const rows = await db.$queryRaw<{ caseId: string }[]>`
    SELECT "caseId" FROM "CaseView" WHERE "companyId" = ${companyId} AND "open" = true AND "accessKeys" && ${viewerKeys}::text[]`;
  return rows.map((r) => r.caseId);
}

/** raisesPage (lib/db/events.ts) for the cases the viewer may open: the last day first, each day's in log order. */
export function visibleRaisesPage(companyId: string, viewerKeys: string[], skip: number, take: number): Promise<{ targetId: string; day: number }[]> {
  return getDb().$queryRaw<{ targetId: string; day: number }[]>`
    SELECT e."targetId", e."day" FROM "CaseEvent" e
    JOIN "CaseView" v ON v."companyId" = e."companyId" AND v."caseId" = e."targetId"
    WHERE e."companyId" = ${companyId} AND e."type" = 'case.raised' AND v."accessKeys" && ${viewerKeys}::text[]
    ORDER BY e."day" DESC, e."seq" ASC OFFSET ${skip} LIMIT ${take}`;
}

/** The ids of the cases the viewer may open inside the window, newest first. */
export async function visibleCaseIds(companyId: string, viewerKeys: string[], window: CaseWindow): Promise<string[]> {
  if (viewerKeys.length === 0) return [];
  const rows = await getDb().$queryRaw<{ caseId: string }[]>`
    SELECT "caseId" FROM "CaseView"
    WHERE "companyId" = ${companyId} AND "accessKeys" && ${viewerKeys}::text[] AND ("open" = true OR "lastDay" >= ${window.sinceDay})
    ORDER BY "lastDay" DESC, "caseId" ASC
    LIMIT ${window.limit}`;
  return rows.map((r) => r.caseId);
}
