// Reading values of unknown shape (parsed JSON, event payloads, request bodies). Pure.

/** A plain object: not null, not an array. */
export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The value when it is a plain object, else null. */
export const recordOrNull = (v: unknown): Record<string, unknown> | null => (isRecord(v) ? v : null);

/** The value when it is a plain object, else `{}`. */
export const asRecord = (v: unknown): Record<string, unknown> => (isRecord(v) ? v : {});

/** Any object that is not null, arrays included. For walkers that also step into arrays. */
export const isObjectLike = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

/** The value when it is any object (arrays included), else `{}`. */
export const asObjectLike = (v: unknown): Record<string, unknown> => (isObjectLike(v) ? v : {});

export const isString = (v: unknown): v is string => typeof v === "string";

/** A string with at least one character (spaces count). */
export const isText = (v: unknown): v is string => typeof v === "string" && v !== "";

/** The value when it is a string, else `fallback`. */
export const textOr = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);

/** The value when it is a string with at least one character, else null. */
export const textOrNull = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

/** The trimmed value when that is not empty, else null. */
export const trimmedOrNull = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** The trimmed value when that is not empty, else `fallback`. */
export const trimmedOr = (v: unknown, fallback: string): string => (typeof v === "string" && v.trim() ? v.trim() : fallback);

/** The trimmed value cut to its first `max` UTF-16 units; "" when it is not a string. */
export const trimmedUpTo = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Something, an @, something with a dot in it. Whether mail arrives there is another question. */
export const isEmail = (v: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/** An http or https address without a space. */
export const isWebUrl = (v: unknown): v is string => typeof v === "string" && /^https?:\/\/\S+$/i.test(v);
