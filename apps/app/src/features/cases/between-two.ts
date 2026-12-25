// Who the server may send the lines of a conversation between two people about an idea (case.commented with withUserId; conversations.ts
// lists them on the page). Without imports: lib/db/viewer-log.ts asks it too.

/** The part of an event these two rules read: a stored row and an event of the log both have it. */
type Said = { type: string; actorUserId?: string | null; payload: unknown };
const fieldsOf = (e: Said) => (e.payload ?? {}) as { withUserId?: unknown; chat?: unknown };

/** Is this row part of a conversation between two people: a line in it, or the mark of how far someone has read it, which names the other one? */
export const isBetweenTwo = (e: Said): boolean =>
  (e.type === "case.commented" && fieldsOf(e).withUserId !== undefined) ||
  (e.type === "case.chat.seen" && String(fieldsOf(e).chat ?? "").startsWith("with:"));

/** May the server send this person the row? A conversation's line: its writer and the person it names. A mark: whoever read. Anything else: yes. */
export const mayReceive = (e: Said, userId: string): boolean =>
  !isBetweenTwo(e) || (e.actorUserId ?? null) === userId || (e.type === "case.commented" && fieldsOf(e).withUserId === userId);
