// What the brief of a case knows beyond the reduced row, and the few values its parts all read.
import type { Me } from "@/features/auth/identity";
import { holdsRole } from "@/features/auth/identity";
import type { ReducedCase } from "@/features/cases/reducer";
import type { T } from "@/i18n";

/** Who is looking, who stands behind the case, what was attached, where it could be passed, and its hand-over history as one line. */
export type CaseFacts = {
  promiseDays: number;
  viewer: Me; // who reads it, by id: a name never says whose case it is
  affected: string[]; // named when raised, plus everyone who said "this affects me too"
  attachments: number;
  updates: number; // new information posted since (each one a re-evaluation)
  passTo: string; // who "Pass to" hands it to: the owner on the map, or my deputy
  history: string; // "From M. Roth, 3 Sept - ..." or "" - built by the page, it knows the calendar
  side?: "desk" | "raiser"; // who reads it: the lead deciding (default), or the raiser - and anyone following it who does not decide (the dashboard)
};

/** One case as one person reads it. */
export type CaseReading = {
  c: ReducedCase;
  f: CaseFacts;
  t: T;
  /** Working days left until the answer is due; negative once it is late. */
  daysLeft: number;
  /** The reader sits on the desk the routing map names for it. */
  ownerIsMe: boolean;
};

export function readingOf(c: ReducedCase, f: CaseFacts, t: T): CaseReading {
  const { route } = c;
  const onOwnerSeat = !!route?.ownerSeatId && f.viewer.seatIds.includes(route.ownerSeatId);
  const ownerIsMe = !!route && (onOwnerSeat || holdsRole(f.viewer, route.ownerRoleId ?? null));
  return { c, f, t, daysLeft: f.promiseDays - c.clock, ownerIsMe };
}
