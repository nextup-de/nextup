// Who is looking, in the forms the rules in features/ ask for, and the people a picker offers. Pure: the workspace's viewer and seats in.
import type { SeatRow } from "@/features/auth/identity";
import type { Actor } from "@/features/cases/permissions";
import type { IdViewer } from "@/features/projects/views";
import type { Viewer } from "./types";

/** Who is looking, by id: the role, the user id and the seats (never the name). */
export const idViewerOf = (viewer: Pick<Viewer, "role" | "actorUserId" | "me">): IdViewer =>
  ({ role: viewer.role, userId: viewer.actorUserId, me: viewer.me });

/** The Actor the server rules are asked with: ids decide, name and handle only label. */
export const actorOf = (viewer: Pick<Viewer, "role" | "persona" | "actorUserId" | "me">): Actor =>
  ({ role: viewer.role, userId: viewer.actorUserId, me: viewer.me, name: viewer.persona.who.name, handle: viewer.persona.who.handle });

/** A person a project can name: a user id and the label to show. */
export type Person = { userId: string; name: string };

/** The people the pickers offer: seats that a user holds (from seed.seats), once per user. */
export function peopleOf(seats: readonly SeatRow[]): Person[] {
  const seen = new Set<string>();
  const out: Person[] = [];
  for (const s of [...seats].sort((a, b) => a.sort - b.sort)) {
    if (s.userId === null || seen.has(s.userId)) continue;
    seen.add(s.userId);
    out.push({ userId: s.userId, name: s.label });
  }
  return out;
}
