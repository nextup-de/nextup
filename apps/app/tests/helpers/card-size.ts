// Teams takes a card of at most 28 KB (docs/plans/2026-11-02_pilot-pages/06-notifications-and-teams.md).
import type { Card } from "@/features/teams/cards";

export const MAX_CARD_BYTES = 28 * 1024;

/** The size Teams limits: the UTF-8 bytes of the JSON. */
export function cardSize(c: Card): number {
  return new TextEncoder().encode(JSON.stringify(c)).length;
}
