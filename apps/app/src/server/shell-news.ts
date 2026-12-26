// What a write changed for the person who made it, instead of their whole log again (actions/events.ts). The part of the shell around the written
// target is cut before the write and after it, by the functions of the full load (shell-data.ts: who may open what, drafts, relations,
// conversations between two, ids under a handle), and the difference is the news.
//
// Null means "load everything", and that is the answer whenever it is not certain that the difference is all of it:
// - the browser is not at the mark of this moment (somebody else wrote, or it has an older page), or the rest of the shell is another one;
// - the write opened or closed a case for this person, or moved one in or out of the window;
// - an event they had is gone, or an older one is there now;
// - anything else of theirs changed while this ran.
// tests/db/shell-news.test.ts compares with the full load.
import type { Viewer } from "@/features/auth/session";
import type { CaseEventType, EventLog, EventPayload } from "@/features/cases/events";
import { changesBetween, type ShellHeld, type ShellNews } from "@/features/cases/shell-news";
import type { Seed } from "@/features/company/types";
import { newestSeq } from "@/lib/db/events";
import { changeMarkFor, restMarkFor } from "@/lib/db/viewer-changes";
import { shellPartFor, shellStampFor, type SentPart } from "@/server/shell-data";

type Write = { id: string; type: CaseEventType; target: string | null; payload: EventPayload };

/** The same cases before and after, but for the one this write raised. */
const sameCases = (before: readonly string[], after: readonly string[], raised: string | null): boolean => {
  const now = after.filter((id) => id !== raised);
  return now.length === before.length && now.every((id) => before.includes(id));
};

/** Is the difference between the two parts sure to be all that changed in this person's log? */
function certain(before: SentPart, after: SentPart, write: Write): boolean {
  const raised = write.type === "case.raised" ? write.target : null;
  // A full window lets the oldest case go when another one comes in.
  if (after.full && !sameCases(before.shipped, after.shipped, null)) return false;
  return before.day === after.day && sameCases(before.openable, after.openable, raised) && sameCases(before.shipped, after.shipped, raised);
}

/**
 * Called right before the write, with the log around it; the function it gives back is called right after. Read in this order, so that nothing
 * written in between can be missed: what is around and what is beside it, then the mark; after the write the mark first.
 */
export async function watchShell(who: Viewer, seed: Seed, log: EventLog, write: Write, held: ShellHeld | undefined): Promise<() => Promise<ShellNews | null>> {
  const nothing = async () => null;
  const { target, type } = write;
  if (!held || target === null || type.startsWith("idea.")) return nothing;
  // Everything the write can touch: its target, the project it names or opens, and what hangs together with them.
  const ids = [...new Set([target, write.payload.projectId, `p_${write.id}`, ...log.events.map((e) => e.target)])].filter((id) => typeof id === "string");
  try {
    const [stamp, since, before, beside] = await Promise.all([
      shellStampFor(who, seed), newestSeq(who.companyId), shellPartFor(who, seed, ids), restMarkFor(who.companyId, who.userId, ids),
    ]);
    if (stamp !== held.stamp || before === null || (await changeMarkFor(who.companyId, who.userId)) !== held.mark) return nothing;
    return async () => {
      try {
        const mark = await changeMarkFor(who.companyId, who.userId);
        const [after, now] = await Promise.all([shellPartFor(who, seed, ids), restMarkFor(who.companyId, who.userId, ids)]);
        if (after === null || now !== beside || !certain(before, after, write)) return null;
        const news = changesBetween(before, after);
        const fresh = news?.added.every((e) => (after.seqs.get(e.id) ?? 0) > since) && news.added.some((e) => e.id === write.id);
        return news && fresh ? { ...news, base: held.mark, mark } : null;
      } catch (e) {
        console.warn("[shell] no news after a write", e instanceof Error ? e.name : "failed");
        return null; // stored all the same: the full load shows it
      }
    };
  } catch (e) {
    console.warn("[shell] no news for a write", e instanceof Error ? e.name : "failed");
    return nothing;
  }
}
