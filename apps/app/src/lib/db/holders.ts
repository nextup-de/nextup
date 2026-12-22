// Seats (OrgRoleHolder rows) as the identity helpers read them (features/auth/identity.ts).
// Every query names the company at the top level, so the tenant guard sees it.
import type { SeatRow } from "@/features/auth/identity";
import { getDb } from "./client";
import { memo } from "./company-memo";
import { byId, readAll } from "./paged";

const seat = { id: true, roleId: true, name: true, userId: true, sort: true } as const;

type HolderRow = { id: string; roleId: string; name: string; userId: string | null; sort: number };
const toSeat = (h: HolderRow): SeatRow => ({ id: h.id, roleId: h.roleId, label: h.name, userId: h.userId, sort: h.sort });

/** The seats of one role, read fresh, in stored order: which of them a raise from the floor goes to. */
export async function roleSeats(companyId: string, roleId: string): Promise<SeatRow[]> {
  // bounded: one role's seats
  const rows = await getDb().orgRoleHolder.findMany({ where: { companyId, roleId }, select: seat });
  return rows.map(toSeat);
}

/** Every seat of one company, by sort. */
export function loadSeats(companyId: string): Promise<SeatRow[]> {
  return memo("seats", companyId, async () => {
    const rows = await readAll((page) => getDb().orgRoleHolder.findMany({ where: { companyId }, orderBy: [{ sort: "asc" }, { id: "asc" }], select: seat, ...page }), byId);
    return rows.map(toSeat);
  });
}
