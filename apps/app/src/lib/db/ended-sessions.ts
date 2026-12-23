// The user sessions somebody signed out of, so that a copy of the cookie stops working too. One row per ended session in the
// table that also holds /admin's watermark (admin-revocation.ts, row "stack"): the id is a hash, so a row names no person and
// opens nothing. A row is dropped once its cookie would have expired anyway.
import { createHash } from "node:crypto";
import { SESSION_TTL_SECONDS } from "@/features/auth/cookie";
import { getDb } from "./client";

const PREFIX = "session:";

/** Of the signed part only: the signature after the dot can be written in more than one way and still be accepted. */
const keyOf = (cookie: string): string => PREFIX + createHash("sha256").update(cookie.split(".")[0]).digest("hex");

export async function saveSessionEnded(cookie: string, now: Date = new Date()): Promise<void> {
  const db = getDb();
  const id = keyOf(cookie);
  await db.adminRevocation.upsert({ where: { id }, create: { id, revokedAt: now }, update: {} });
  await db.adminRevocation.deleteMany({ where: { id: { startsWith: PREFIX }, revokedAt: { lt: new Date(now.getTime() - SESSION_TTL_SECONDS * 1000) } } });
}

export async function sessionEnded(cookie: string): Promise<boolean> {
  return (await getDb().adminRevocation.findUnique({ where: { id: keyOf(cookie) }, select: { id: true } })) !== null;
}
