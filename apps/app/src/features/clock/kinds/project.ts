// The project area of the clock: its kinds and the working days they wait. New project kinds go here, never in ../due.ts;
// what falls due is worked out in features/due/kinds/project.ts.

export const PROJECT_DUE_KINDS = [
  "start", "measure", "confirm", "lead", "invite", "draft", "late", "blocked", "quiet", "stalled", "update", "vacant", "reward",
] as const;
export type ProjectDueKind = (typeof PROJECT_DUE_KINDS)[number];

/** A draft's lead has not answered: a reminder after this many working days ... */
export const LEAD_REMIND_DAYS = 2;
/** ... and after this many the draft goes back to the decider, who becomes the lead. */
export const LEAD_RETURN_DAYS = 4;
/** A person invited to a draft has not answered: a reminder after this many working days ... */
export const INVITE_REMIND_DAYS = 2;
/** ... and after this many the invitation lapses and the lead may invite someone else. */
export const INVITE_LAPSE_DAYS = 5;
/** A draft past its start day went to the seat above: one more reminder to that seat this many working days later. */
export const DRAFT_UP_DAYS = 3;

// A project that keeps moving: working days.
/** A step is late for its lead this many working days after its due day. */
export const LATE_LEAD_DAYS = 2;
/** A running project with no activity for this many working days: a reminder to the lead. */
export const QUIET_DAYS = 5;
/** Still nothing this many working days after the quiet fact: the sponsor's desk. */
export const STALLED_DAYS = 3;
/** No weekly update this many working days after the check-in day: one reminder to the lead. */
export const UPDATE_REMIND_DAYS = 2;
/** Still no lead this many working days after project.lead.vacated. */
export const VACANT_DAYS = 5;
/** A pause lasts at most this many working days. */
export const PAUSE_MAX_DAYS = 20;
/** A started project without a goal date is done by this many working days after its start. */
export const DONE_BY_DEFAULT_DAYS = 30;
// A result that closes properly.
/** A reward still due this many working days after the confirmation that made it due: one reminder to every manager. */
export const REWARD_REMIND_DAYS = 10;
