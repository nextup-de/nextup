// Is a signed session still good? The cookie proves who signed in and when; this checks that the
// facts it carries are still true, so a session ends when the company, the person or their role
// changes underneath it - not eight hours later. A new personal login code ends it too: replacing
// a lost or leaked code is how it is shut out, and a session opened with the old one goes with it.
//
// Two reads by primary key per server render or action (the second: has somebody signed out of this session?). The proxy stays signature-only (no database in
// the hot path); the layout and every server action come through here.
import { createHash } from "node:crypto";
import type { SessionClaims } from "@/features/auth/cookie";
import { getDb } from "./client";

export async function sessionStillValid(
  c: Pick<SessionClaims, "cid" | "slug" | "uid" | "role" | "ep"> & { iat: number },
): Promise<boolean> {
  const user = await getDb().user.findFirst({
    where: { id: c.uid, companyId: c.cid },
    select: { role: true, active: true, loginCodeAt: true, company: { select: { slug: true, sessionEpoch: true } } },
  });
  // Whole seconds, like the cookie: a login with the new code in the same second it was issued stays.
  const codeAt = user?.loginCodeAt ? Math.floor(user.loginCodeAt.getTime() / 1000) : 0;
  return Boolean(
    user && user.active && user.role === c.role && user.company.slug === c.slug && user.company.sessionEpoch === c.ep && c.iat >= codeAt,
  );
}

// The sessions somebody signed out of, so that a copy of the cookie stops working too: one row each in the table that also holds
// /admin's watermark (admin-revocation.ts, row "stack"). The id is a hash, so a row names no person and opens nothing.
const ENDED = "session:";

/** Of the signed part only: the signature after the dot can be written in more than one way and still be accepted. */
const endedKey = (cookie: string): string => ENDED + createHash("sha256").update(cookie.split(".")[0]).digest("hex");

/** Remembers that this session is over, and forgets the ones older than `keepSeconds`, a cookie's lifetime: they have expired. */
export async function saveSessionEnded(cookie: string, keepSeconds: number, now: Date = new Date()): Promise<void> {
  const db = getDb();
  const id = endedKey(cookie);
  await db.adminRevocation.upsert({ where: { id }, create: { id, revokedAt: now }, update: {} });
  await db.adminRevocation.deleteMany({ where: { id: { startsWith: ENDED }, revokedAt: { lt: new Date(now.getTime() - keepSeconds * 1000) } } });
}

export async function sessionEnded(cookie: string): Promise<boolean> {
  return (await getDb().adminRevocation.findUnique({ where: { id: endedKey(cookie) }, select: { id: true } })) !== null;
}
