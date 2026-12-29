// Who a case can be handed to, as options to pick from: the pass sheet (components/shell/InputSheet.tsx) and the inbox's bulk bar.
import type { Me, SeatRow } from "@/features/auth/identity";
import type { Route } from "@/features/company/types";
import type { T } from "@/i18n";

/** One line of a sheet's list: `sub` says in grey what the label does not. */
export type Option = { id: string; label: string; sub: string };

/**
 * The seats a case can be handed to: the route's owner and deputy first, then the other routes' owners (the team
 * leaders), each once, never a seat of the person handing it over. The id is the seat id, the label is the seat's label.
 */
export function handCandidates(
  route: Route | null, routes: readonly Route[], seats: readonly SeatRow[], me: Me, t: T, deptName: (id: string) => string,
): Option[] {
  const out: Option[] = [];
  const add = (seatId: string | null | undefined, sub: string) => {
    if (!seatId || me.seatIds.includes(seatId) || out.some((x) => x.id === seatId)) return;
    const seat = seats.find((s) => s.id === seatId);
    if (seat) out.push({ id: seat.id, label: seat.label, sub });
  };
  if (route) {
    add(route.ownerSeatId, t("shell.handOwner", { role: route.owner.role, dept: deptName(route.owner.dept) }));
    const ownerIsMe = route.ownerSeatId && me.seatIds.includes(route.ownerSeatId);
    add(route.deputySeatId, t(ownerIsMe ? "shell.handDeputyYours" : "shell.handDeputy"));
  }
  routes.forEach((r) => add(r.ownerSeatId, r.owner.role + " · " + deptName(r.owner.dept)));
  return out;
}
