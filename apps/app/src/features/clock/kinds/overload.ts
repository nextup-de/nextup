// The overload area of the clock: its kinds. What falls due is worked out in features/due/kinds/overload.ts.

/**
 * away: a case on an away holder's seat goes to the seat that answers for it; overflow: a case on a desk at overflow goes to the deputy desk or the appointed
 * cover; overloaded: a desk reached the up or the overflow level; cleared: a desk with an open episode is under up again.
 */
export const OVERLOAD_DUE_KINDS = ["away", "overflow", "overloaded", "cleared"] as const;
export type OverloadDueKind = (typeof OVERLOAD_DUE_KINDS)[number];
