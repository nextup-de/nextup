// Prisma's `mode: "insensitive"` is ILIKE on Postgres: in the value, `_` matches any one character, `%` any text and
// `\` escapes. An email or id is never a pattern, so these escape the three and keep only the case-blindness:
// a_b@x.ch then finds A_B@x.ch, never axb@x.ch.

/** `value` as an ILIKE pattern that matches only itself. */
export const likeLiteral = (value: string): string => value.replace(/[\\%_]/g, (c) => "\\" + c);

/** Prisma filter: equal to `value`, ignoring case, nothing else. */
export const sameText = (value: string) => ({ equals: likeLiteral(value), mode: "insensitive" as const });
