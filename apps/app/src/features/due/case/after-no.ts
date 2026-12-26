// What a no leaves on the clock: a not-now that comes back on its day, and a second look somebody asked for.
import { decidedThisCycle, decisionKey } from "@/features/cases/no";
import type { State } from "@/features/cases/reducer";
import type { Due, SeatAbove } from "@/features/clock/due";
import { idemKeyOf, targetSeat } from "@/features/due/kinds/shared";
import { cycleOf, hasCycleFact, type ReducedCase } from "./cycle";

/**
 * A not-now comes back on its day: the clock writes case.reopened itself, once per decision (its place in the history, never
 * its day). It opens on the route owner's first occupied seat, else the org's fallback desk, else on nobody's (the reducer
 * then picks the desk).
 */
export function revisitDue(state: State, c: ReducedCase, today: number, fallbackSeatId: string | null): Due | null {
  const d = c.decided;
  if (d === null || d.answer !== "no" || d.revisitDay === null || d.revisitDay > today || !decidedThisCycle(c)) return null;
  const to = targetSeat(state, c.route, false) ?? fallbackSeatId;
  return { kind: "revisit", target: c.id, dueDay: d.revisitDay, toRoleHolderId: to, idemKey: `clk:revisit:${decisionKey(c)}:${cycleOf(c)}` };
}

type Appeal = NonNullable<ReducedCase["appeal"]>;

/** The seat above the desk that owes the second look, never one of a role the person who said no holds. */
function seatAboveAppeal(state: State, c: ReducedCase, appeal: Appeal, above: SeatAbove): string | null {
  const deskOfAppeal = appeal.seatId === null ? null : state.seats.find((s) => s.id === appeal.seatId)?.roleId ?? null;
  const desk = deskOfAppeal ?? c.route?.deputyRoleId ?? null;
  if (desk === null) return null;
  const noSayer = c.decided?.byUserId ?? null;
  const rolesOfNoSayer = state.seats.filter((s) => noSayer !== null && s.userId === noSayer).map((s) => s.roleId);
  return above(desk, [...new Set(rolesOfNoSayer)]);
}

/** A second look nobody answered: the desk is reminded when the answer is due, the seat above escalation_days later. */
export function appealDues(state: State, c: ReducedCase, today: number, above: SeatAbove, promiseDays: number): Due[] {
  const appeal = c.appeal;
  if (appeal === null || appeal.decided !== null || c.decided?.answer !== "no") return [];
  const out: Due[] = [];
  const first = appeal.day + promiseDays;
  if (today >= first && !hasCycleFact(c, "appeal", first)) {
    out.push({ kind: "appeal", target: c.id, dueDay: first, toRoleHolderId: appeal.seatId, idemKey: idemKeyOf("appeal", c.id, first) });
  }
  const { escalationDays } = state.rules;
  const second = first + escalationDays;
  if (escalationDays > 0 && today >= second && !hasCycleFact(c, "appeal", second, 2)) {
    const to = seatAboveAppeal(state, c, appeal, above);
    out.push({ kind: "appeal", target: c.id, dueDay: second, check: 2, toRoleHolderId: to, idemKey: idemKeyOf("appeal", c.id, second, 2) });
  }
  return out;
}
