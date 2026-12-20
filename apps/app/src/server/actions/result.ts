// What a server action returns: `{ ok: true, data }`, or `{ ok: false, error }` with the code of why not (for most
// actions a message key the caller shows as it is). One shape, so a caller reads every action the same way.
import type { MessageKey } from "@/i18n";

export type ActionOk<T> = { ok: true; data: T };
export type ActionFail<E extends string = MessageKey> = { ok: false; error: E };
export type ActionResult<T = null, E extends string = MessageKey> = ActionOk<T> | ActionFail<E>;

/** Done; `data` is what the caller needs back (null when nothing). */
export function ok(): ActionOk<null>;
export function ok<T>(data: T): ActionOk<T>;
export function ok<T>(data?: T): ActionOk<T | null> {
  return { ok: true, data: data === undefined ? null : data };
}

/** Not done, and why. */
export const fail = <E extends string>(error: E): ActionFail<E> => ({ ok: false, error });
