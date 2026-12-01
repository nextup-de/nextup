// An idea's own SharePoint folder as the Files page reads it (Kevin, 1 Dec 2026): the share id of the folder the folder job made for it
// (case.folder), and the idea as the page's owner - its id, its title and that one link - so the project's Files page can show it. Pure.
import type { State } from "@/features/cases/reducer";
import type { Link } from "@/features/projects/types";
import { folderOf } from "./link";

/** The share id of the idea's folder; null while it has none; undefined when there is no such idea. */
export function ideaShareId(state: Pick<State, "cases">, caseId: string): string | null | undefined {
  const c = state.cases.find((x) => x.id === caseId);
  if (!c) return undefined;
  return c.folder ? folderOf(c.folder) : null;
}

/** The idea as the owner of a Files page: no steps, its folder the one SharePoint link. */
export function ideaFilesOwner(c: { id: string; title: string; folder: string | null }): { id: string; title: string; links: Link[]; steps: [] } {
  const links: Link[] = c.folder ? [{ system: "sharepoint", url: c.folder, key: "", stepId: null, day: 0 }] : [];
  return { id: c.id, title: c.title, links, steps: [] };
}
