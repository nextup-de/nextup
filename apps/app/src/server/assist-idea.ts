// The idea the NextUp AI panel talks about (features/assist/idea.ts), read on the server for the signed-in viewer: only a case
// they may open, as the idea's Files page reads it (server/actions/idea-files.ts). null for anything else. Never throws.
import { ideaBrief } from "@/features/assist/idea";
import { reduce } from "@/features/cases/reducer";
import { loadSeed } from "@/lib/db/companies";
import { loadLogFor, seedForViewer, type LogViewer } from "@/lib/db/viewer-log";

export async function ideaBriefFor(slug: string, viewer: LogViewer & { companyId: string }, caseId: string): Promise<string | null> {
  try {
    const seed = await loadSeed(slug);
    if (!seed) return null;
    const { log, caseIds, projectIds } = await loadLogFor(viewer.companyId, viewer, new Date(), seed);
    // Projected companies list what this viewer may open; an unprojected one shows its whole log to every member.
    if (caseIds && !caseIds.includes(caseId)) return null;
    const state = reduce(caseIds && projectIds ? seedForViewer(seed, caseIds, projectIds) : seed, log);
    const c = state.cases.find((x) => x.id === caseId);
    return c ? ideaBrief(c) : null;
  } catch (err) {
    console.warn("[assist] idea read failed:", err instanceof Error ? err.name : "error");
    return null;
  }
}
