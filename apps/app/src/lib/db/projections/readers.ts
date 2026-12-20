// Readers over the CaseView rows (VIS/D7). Each answers for the one company it is asked about:
// every query names the companyId, and the key overlap goes through $queryRaw with parameters only.
import { getDb } from "../client";

export type CaseViewRow = {
  caseId: string; kind: string; status: string; open: boolean; routeId: string | null; assigneeSeatId: string | null;
  assigneeRoleId: string | null; escalatedRoleId: string | null; fromUserId: string | null; dueDay: number;
  firstAnswerDay: number | null; lastDay: number; lastSeq: number; accessKeys: string[];
};

/** The shipping window of VIS/D9: open cases always, closed ones back to `sinceDay`, at most `limit` newest by lastDay. */
export type CaseWindow = { sinceDay: number; limit: number };

const COLUMNS = {
  caseId: true, kind: true, status: true, open: true, routeId: true, assigneeSeatId: true, assigneeRoleId: true,
  escalatedRoleId: true, fromUserId: true, dueDay: true, firstAnswerDay: true, lastDay: true, lastSeq: true, accessKeys: true,
} as const;

/** One case's row, or null. */
export async function caseView(companyId: string, caseId: string): Promise<CaseViewRow | null> {
  return getDb().caseView.findUnique({ where: { companyId_caseId: { companyId, caseId } }, select: COLUMNS });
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
