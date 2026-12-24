// The dev panel's "Inbox of" (DevPanel.tsx): the route owners' seats, then any other seat that holds a case right
// now; one button per seat.
import type { SeatRow } from "@/features/auth/identity";
import type { State } from "@/features/cases/reducer";
import { deskSeats } from "@/features/cases/selectors";
import type { Seed } from "@/features/company/types";

export function deskPicksOf(seed: Seed, S: State): SeatRow[] {
  const deskPicks: SeatRow[] = [];
  for (const id of [...seed.routes.map((r) => r.ownerSeatId), ...deskSeats(S).map((s) => s.id)]) {
    const seat = id ? seed.seats.find((s) => s.id === id) : undefined;
    if (seat && !deskPicks.some((s) => s.id === seat.id)) deskPicks.push(seat);
  }
  return deskPicks;
}
