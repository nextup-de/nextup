// The number of a project (P-14) counts the company's projects in the order they were opened. A part of the log (log-walk.ts) opens only the
// projects in it, so whoever writes a number down from one asks here: the yes of every case decides it, and nothing else in the log does.
import type { EventPayload } from "@/features/cases/events";
import { getDb } from "./client";

type Yes = { id: string; type: string; actorUserId: string | null; targetId: string | null; payload: unknown };

/**
 * The projects these rows open, in that order: what features/cases/handlers/decide.ts and approvals.ts do with a yes, without the rest of
 * the case. A yes on a case that is decided opens nothing, and a case that waits for approval is decided only by its run.
 */
export function openedInOrder(rows: readonly Yes[], open: Iterable<string>): string[] {
  const out = new Set(open);
  const decided = new Set<string>();
  const waiting = new Map<string, string>(); // case -> the project its run is about
  for (const r of rows) {
    const pl = (r.payload ?? {}) as EventPayload, kase = r.targetId ?? "";
    if (r.type === "case.provisional") {
      if (pl.supplement === true || pl.resend === true || decided.has(kase) || waiting.has(kase)) continue;
      const project = pl.projectId || `p_${r.id}`;
      waiting.set(kase, project);
      if (pl.parallel !== true) out.add(project); // a parallel run opens it with the last yes
    } else if (r.type === "case.decided") {
      const run = waiting.get(kase);
      if (run !== undefined && r.actorUserId !== null) continue;
      const project = run ?? pl.projectId;
      if (pl.answer !== "no" && !decided.has(kase) && project) out.add(project);
      decided.add(kase);
      waiting.delete(kase);
    } else if (r.type !== "case.appeal.decided" || pl.uphold === false) decided.delete(kase);
  }
  return [...out];
}

/** Project id -> its number in the whole log. `seeded`: the projects the company's seed opens, which come first. */
export async function projectNumbers(companyId: string, seeded: readonly string[]): Promise<Map<string, number>> {
  // all rows: every yes of the company, by the index on (companyId, type, seq); a tenth of the log
  const rows = await getDb().caseEvent.findMany({
    where: { companyId, type: { in: ["case.decided", "case.provisional", "case.reopened", "case.appeal.decided"] } },
    orderBy: { seq: "asc" },
    select: { id: true, type: true, actorUserId: true, targetId: true, payload: true },
  });
  return new Map(openedInOrder(rows, seeded).map((id, k) => [id, k + 1]));
}
