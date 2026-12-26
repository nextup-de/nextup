// What the app shell sends the browser of one signed-in person: their part of the log and the seed that goes with it. The one place both are
// put together, and where people under a handle get the ids made for one idea (server/veil.ts); tests/db/anonymous-ids.test.ts reads what comes out.
import type { EventLog } from "@/features/cases/events";
import type { Seed } from "@/features/company/types";
import { orDemo } from "@/lib/db/client";
import { veilFor } from "@/server/veil";
import { loadLogFor, membersOfViewer, seedForViewer, type LogViewer } from "@/lib/db/viewer-log";

type ShellData = { log: EventLog | null; seed: Seed };

/** Only what this viewer may open inside the window; the rest of a case loads on its own page. No CaseView rows yet = the full log and the full seed. */
export async function shellDataFor(who: LogViewer & { companyId: string }, fullSeed: Seed): Promise<ShellData> {
  const viewer = { userId: who.userId, role: who.role };
  return orDemo<ShellData>(async () => {
    const [shipped, members] = await Promise.all([loadLogFor(who.companyId, viewer, new Date(), fullSeed), membersOfViewer(who.companyId, who.userId)]);
    const cut = shipped.caseIds && shipped.projectIds ? seedForViewer(fullSeed, shipped.caseIds, shipped.projectIds) : fullSeed;
    const { events, seed, facts } = await veilFor(who.companyId, viewer, shipped.log.events, cut, fullSeed);
    return { log: { events, day: shipped.log.day }, seed: { ...seed, ...(members.length ? { members } : {}), viewerFacts: facts } };
  }, () => ({ log: null, seed: fullSeed }));
}
