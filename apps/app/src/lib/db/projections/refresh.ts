// After an event is stored, the rows that say who may open its case follow (case-view.ts). That step never fails the write, so
// a failure here must not be forgotten either: until the row is written, somebody who was taken off a case can still open it.
// It is tried again at once, and what still fails is kept for the repair round (server/projection-repair.ts).
import { projectCases } from "./case-view";

/** Company id -> the targets whose rows could not be written. Lost with the process: the first round after a start checks every row. */
const owed = new Map<string, Set<string>>();

const TRIES = 2;

/** projectCases for a caller whose event is stored already: never throws. */
export async function refreshViews(companyId: string, targets: readonly string[], now?: Date): Promise<void> {
  for (let i = 1; i <= TRIES; i++) {
    try {
      return await projectCases(companyId, [...targets], now);
    } catch (err) {
      console.error(`projectCases failed (try ${i})`, err);
    }
  }
  owed.set(companyId, new Set([...(owed.get(companyId) ?? []), ...targets]));
}

/** Write what is still owed. What fails again stays owed. */
export async function settleViews(now?: Date): Promise<void> {
  for (const [companyId, targets] of [...owed]) {
    owed.delete(companyId);
    await refreshViews(companyId, [...targets], now); // sequential: a repair, not a burst
  }
}
