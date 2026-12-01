// An idea's own SharePoint folder as its Files page reads it (Kevin, 1 Dec 2026): the share id of the folder the folder job made for it
// (case.folder). Pure.
import type { State } from "@/features/cases/reducer";
import { folderOf } from "./link";

/** The share id of the idea's folder; null while it has none; undefined when there is no such idea. */
export function ideaShareId(state: Pick<State, "cases">, caseId: string): string | null | undefined {
  const c = state.cases.find((x) => x.id === caseId);
  if (!c) return undefined;
  return c.folder ? folderOf(c.folder) : null;
}

