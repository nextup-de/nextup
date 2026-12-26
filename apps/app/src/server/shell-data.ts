// What the app shell sends the browser of one signed-in person: their part of the log and the seed that goes with it.
// The one place both are put together, so what leaves the server can be asked of a test (tests/db/anonymous-ids.test.ts).
import type { EventLog } from "@/features/cases/events";
import type { Seed } from "@/features/company/types";
import { orDemo } from "@/lib/db/client";
import { loadLogFor, membersOfViewer, seedForViewer, type LogViewer } from "@/lib/db/viewer-log";

type ShellData = { log: EventLog | null; seed: Seed };

/** Only what this viewer may open inside the window; the rest of a case loads on its own page. No CaseView rows yet = the full log and the full seed. */
export async function shellDataFor(who: LogViewer & { companyId: string }, fullSeed: Seed): Promise<ShellData> {
  const [shipped, members] = await Promise.all([
    orDemo(() => loadLogFor(who.companyId, { userId: who.userId, role: who.role }, new Date(), fullSeed), () => null),
    orDemo(() => membersOfViewer(who.companyId, who.userId), () => []),
  ]);
  const cut = shipped?.caseIds && shipped.projectIds ? seedForViewer(fullSeed, shipped.caseIds, shipped.projectIds) : fullSeed;
  return { log: shipped?.log ?? null, seed: members.length ? { ...cut, members } : cut };
}
