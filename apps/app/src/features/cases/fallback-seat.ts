// The company's fallback desk: the head of the org chart. Pure; read by the raise placement (stamp.ts), the
// reducer, the approval rules and the clock. Imports types only, so the approval rules can use it without a cycle.
import type { SeatRow } from "@/features/auth/identity";
import type { SeedRole } from "@/features/demo/types";

/**
 * The desk for a raise that no route owns (decisions Q2.1 and Q1.9): the head of the org chart, which passes it
 * on or answers it. That is the occupied seat of the top role with the most roles under it, so a stray role
 * without a boss is not taken for the head; ties go to the seat listed first. null when the company has no
 * org chart or nobody sits at its top - the raise then lands on no desk, as before.
 */
export function fallbackSeat(seed: { seats?: readonly SeatRow[]; roles?: readonly SeedRole[] }): SeatRow | null {
  const roles = seed.roles ?? [];
  const known = new Set(roles.map((r) => r.id));
  const under = (id: string, seen: Set<string>): number =>
    roles.filter((r) => r.reportsToId === id && !seen.has(r.id)).reduce((n, r) => n + 1 + under(r.id, seen.add(r.id)), 0);
  const seats = [...(seed.seats ?? [])].sort((a, b) => a.sort - b.sort);
  const heads = roles
    .filter((r) => r.reportsToId === null || !known.has(r.reportsToId))
    .flatMap((r) => {
      const seat = seats.find((s) => s.roleId === r.id && s.userId !== null);
      return seat ? [{ seat, below: under(r.id, new Set([r.id])) }] : [];
    });
  return heads.sort((a, b) => b.below - a.below || a.seat.sort - b.seat.sort)[0]?.seat ?? null;
}
