import type { Workspace } from "@/components/workspace/types";
import { peopleOf } from "@/components/workspace/viewer";

/** Seats and available company users are joined by id, never by their label. */
export function panelPeople(workspace: Pick<Workspace, "seed" | "tenant">) {
  const people = new Map(peopleOf(workspace.seed.seats).map((p) => [p.userId, p]));
  for (const user of workspace.tenant.users ?? []) {
    if (user.id) people.set(user.id, { userId: user.id, name: user.name });
  }
  return [...people.values()];
}
