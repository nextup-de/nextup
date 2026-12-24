// The raise notice as a writer: the mail and Teams channels note it on the case as system:mail. Pure.

/** Who the note on the case is from. */
export const NOTICE_ACTOR = "system:mail";

/** Did a channel write this note? The name alone is not enough: a person's event always carries their user id. */
export const byNotice = (e: { actor: string; actorUserId?: string | null }): boolean => e.actor === NOTICE_ACTOR && (e.actorUserId ?? null) === null;
