// The approval area of the clock: its kinds and the working days they wait. What each kind means and when it falls due is in
// features/due/kinds/approval.ts.

export const APPROVAL_DUE_KINDS = ["review", "approval", "council", "rule", "step"] as const;
export type ApprovalDueKind = (typeof APPROVAL_DUE_KINDS)[number];

/** Working days after the raise the review seat is reminded. */
export const REVIEW_REMIND_DAYS = 1;
