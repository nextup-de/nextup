// The routing table's form helpers. Pure.

/** The id of the review form; the per-route review selects in the table post with it. */
export const REVIEW_FORM = "routing-review-form";

/** Keywords typed with commas, as the routing drawer and its keyword chips read them. */
export const splitWords = (v: string) => v.split(",").map((w) => w.trim()).filter(Boolean);
