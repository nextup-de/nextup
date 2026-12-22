"use server";
// The delivery line under a message the writer also sent by Teams or mail (Paper "Messages · interactions" 6). Only ever the signed-in
// person's own messages: the event must be theirs, in their company; the person it was for is read from the event, never from the arguments.
import { getViewerFor } from "@/features/auth/session";
import { deliveryKeyPrefix, deliveryOf, type Delivery } from "@/features/notify/delivery";
import { getDb, hasDatabase } from "@/lib/db/client";
import { z } from "zod";
import { parseInput } from "./input";

const MAX = 50;
const DeliveryInput = z.tuple([z.string(), z.array(z.string())]);
const RetryInput = z.tuple([z.string(), z.string()]);

/** The messages among `eventIds` that the viewer wrote and sent by Teams or mail, each with the person it was for. */
async function ownMessages(slug: string, eventIds: string[]) {
  const viewer = hasDatabase() ? await getViewerFor(slug) : null;
  if (!viewer || eventIds.length === 0) return null;
  // bounded: at most MAX of the ids given
  const rows = await getDb().caseEvent.findMany({
    where: { companyId: viewer.companyId, id: { in: eventIds.slice(0, MAX) }, actorUserId: viewer.userId, type: { in: ["case.commented", "case.answered"] } },
    select: { id: true, payload: true },
  });
  return { viewer, messages: rows.flatMap((r) => {
    const p = (r.payload ?? {}) as { sendVia?: unknown };
    const picked: "teams" | "mail" | null = p.sendVia === "teams" ? "teams" : p.sendVia === "mail" ? "mail" : null;
    return picked ? [{ id: r.id, picked }] : [];
  }) };
}

/** How far each of the viewer's own messages got outside NextUp: event id → delivery. Absent: sent only in NextUp, or nothing written yet. */
export async function messageDeliveryAction(slug: string, eventIds: string[]): Promise<Record<string, Delivery>> {
  if (!parseInput(DeliveryInput, [slug, eventIds])) return {};
  const own = await ownMessages(slug, eventIds);
  if (!own || own.messages.length === 0) return {};
  // bounded: the notices of at most MAX messages, a few each
  const rows = await getDb().outboxMessage.findMany({
    where: { companyId: own.viewer.companyId, OR: own.messages.map((m) => ({ key: { startsWith: `loop:${m.id}:` } })) },
    select: { key: true, channel: true, status: true, readAt: true, recipientUserId: true },
  });
  const out: Record<string, Delivery> = {};
  for (const m of own.messages) {
    // The rows for the person the message was for: every row of the notice except the writer's own (there are none) and followers' copies.
    const mine = rows.filter((r) => r.recipientUserId !== null && r.key.startsWith(deliveryKeyPrefix(m.id, r.recipientUserId)));
    const to = mine.find((r) => r.channel === m.picked)?.recipientUserId ?? mine.find((r) => r.channel !== "inapp")?.recipientUserId;
    const d = to ? deliveryOf(mine.filter((r) => r.recipientUserId === to), m.picked) : null;
    if (d) out[m.id] = d;
  }
  return out;
}

/** Try a message that was not delivered again: its failed outside rows go back to pending. A skipped row (the company held notices back) stays. */
export async function retryMessageAction(slug: string, eventId: string): Promise<boolean> {
  if (!parseInput(RetryInput, [slug, eventId])) return false;
  const own = await ownMessages(slug, [eventId]);
  if (!own || own.messages.length === 0) return false;
  const r = await getDb().outboxMessage.updateMany({
    where: { companyId: own.viewer.companyId, key: { startsWith: `loop:${eventId}:` }, channel: { in: ["teams", "mail"] }, status: "failed" },
    data: { status: "pending", attempt: 0, nextAt: new Date(), lastError: null },
  });
  return r.count > 0;
}
