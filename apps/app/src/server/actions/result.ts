// What a server action returns: `{ ok: true, data }`, or `{ ok: false, error }` with the code of why not (for most
// actions a message key the caller shows as it is). One shape, so a caller reads every action the same way.
import type { MessageKey } from "@/i18n";

export type ActionOk<T> = { ok: true; data: T };
/** `X` is what a refusal carries besides its code, e.g. the field errors of a form or the checks that failed. */
export type ActionFail<E extends string = MessageKey, X extends object = NoMore> = { ok: false; error: E } & X;
export type ActionResult<T = null, E extends string = MessageKey, X extends object = NoMore> = ActionOk<T> | ActionFail<E, X>;
type NoMore = Record<never, never>;

/** Done; `data` is what the caller needs back (null when nothing). */
export function ok(): ActionOk<null>;
export function ok<T>(data: T): ActionOk<T>;
export function ok<T>(data?: T): ActionOk<T | null> {
  return { ok: true, data: data === undefined ? null : data };
}

/** Not done, and why; `more` adds what the caller needs to show the refusal. */
export function fail<E extends string>(error: E): ActionFail<E>;
export function fail<E extends string, X extends object>(error: E, more: X): ActionFail<E, X>;
export function fail<E extends string, X extends object>(error: E, more?: X): ActionFail<E, X | NoMore> {
  return { ...more, ok: false, error };
}

/** The data of a result, or null when it was refused: for a caller that only needs to know whether it got one. */
export const dataOrNull = <T>(r: ActionOk<T> | { ok: false }): T | null => (r.ok ? r.data : null);

/** A form state's refusal: the failed result, or null before the first submit and after a success. */
export const refusalOf = <R extends { ok: boolean }>(r: R | null): Extract<R, { ok: false }> | null =>
  r && !r.ok ? (r as Extract<R, { ok: false }>) : null;
