// Keeps the rows that say who may open a case in step with the log. Every minute it writes what a failed write still owes
// (lib/db/projections/refresh.ts); once after a start and then once a day it compares every company's rows with its log, for a
// server that stopped between an event and its row.
//
// Not a "use server" module.
import { getDb, hasDatabase } from "@/lib/db/client";
import { repairProjections } from "@/lib/db/projections/case-view";
import { settleViews } from "@/lib/db/projections/refresh";
import { startLoop } from "@/server/loop";

const EVERY_MS = 60_000;
const CHECK_MS = 24 * 60 * 60_000;

let checkedAt: number | null = null;

async function repairRound(now: Date = new Date()): Promise<void> {
  if (!hasDatabase()) return;
  await settleViews();
  if (checkedAt !== null && now.getTime() - checkedAt < CHECK_MS) return;
  checkedAt = now.getTime();
  // small table: the companies of one stack
  const companies = await getDb().company.findMany({ select: { id: true, slug: true } });
  for (const { id, slug } of companies) {
    try {
      const repaired = await repairProjections(id); // sequential: each one reads a whole log
      if (repaired.length > 0) console.warn(`[views] ${slug}: ${repaired.length} rows were behind the log and are written anew`);
    } catch (err) {
      console.warn(`[views] ${slug}:`, err instanceof Error ? err.name : "error");
    }
  }
}

export function startProjectionRepair(): void {
  startLoop({ key: "__nextupProjectionRepair", everyMs: EVERY_MS, round: () => repairRound(), keepsAlive: false });
}
