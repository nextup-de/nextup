import type { SeatRow } from "@/features/auth/identity";

export const toggle = (list: string[], n: string) => (list.includes(n) ? list.filter((x) => x !== n) : list.concat([n]));

// The labels of user ids, for the event and the toast (shown only).
export const labelsOf = (seats: readonly SeatRow[], ids: readonly string[]) => ids.map((id) => seats.find((s) => s.userId === id)?.label ?? id);
