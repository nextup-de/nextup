// How far a message the writer also sent by Teams or mail got (Paper "Messages · interactions" 6; Kevin, 4 Dec 2026): the outbox rows of
// that message for the person it was for. Sending while a row waits, sent once it went, not delivered when it failed, and read once
// the person opened its copy in NextUp. Pure: the rows come from the caller.

export type DeliveryRow = { key: string; channel: string; status: string; readAt: Date | null };
/** `retry`: it failed and may be sent again (a row the company held back, "skipped", may not). */
export type Delivery = { channel: "teams" | "mail"; state: "sending" | "sent" | "failed"; read: boolean; retry: boolean };

/** The key prefix of every row a loop notice wrote for one person (features/notify/plan.ts: `loop:<event>:<person>`, `…:<channel>`, `…:app`). */
export const deliveryKeyPrefix = (eventId: string, userId: string): string => `loop:${eventId}:${userId}`;

/**
 * The delivery of one message by the channel the writer picked. Teams that did not reach the person went by mail (the plan's fallback),
 * so a picked Teams without a Teams row is read from the mail row. Null when no outside row exists (yet).
 */
export function deliveryOf(rows: readonly DeliveryRow[], picked: "teams" | "mail"): Delivery | null {
  const of = (c: string) => rows.find((r) => r.channel === c);
  const row = of(picked) ?? (picked === "teams" ? of("mail") : undefined);
  if (!row || (row.channel !== "teams" && row.channel !== "mail")) return null;
  const state = row.status === "sent" ? "sent" : row.status === "failed" || row.status === "skipped" ? "failed" : "sending";
  return { channel: row.channel, state, read: of("inapp")?.readAt != null, retry: row.status === "failed" };
}
