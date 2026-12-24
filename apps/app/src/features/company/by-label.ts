// The ONE place a display label meets an id (docs/IDENTITY.md). Older events and stored content name people by label only;
// what binds or backfills them asks here. Nothing else matches a label to an id - not a page, not a reducer, not a selector.
import type { SeatRow } from "@/features/auth/identity";

export type LabelUser = { id: string; name: string; handle: string | null };

/** The id of the ONE user whose name or handle equals the trimmed label; null when none or several. */
export function userByLabel(users: readonly LabelUser[], label: string): string | null {
  const l = label.trim();
  if (!l) return null;
  const hits = users.filter((u) => u.name === l || u.handle === l);
  return hits.length === 1 ? hits[0].id : null;
}

/** The first seat by sort whose label equals the trimmed label; null when none. */
export function seatByLabel(seats: readonly SeatRow[], label: string): string | null {
  const l = label.trim();
  if (!l) return null;
  return [...seats].sort((a, b) => a.sort - b.sort).find((s) => s.label === l)?.id ?? null;
}
