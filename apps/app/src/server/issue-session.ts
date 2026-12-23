// Mint and set the session cookie. Shared by login and by the dev panel's "switch person", so
// there is exactly one place that decides what a session looks like and how the cookie is scoped.
//
// Not a "use server" module: it is a helper those actions call, not an action itself.
import { cookies } from "next/headers";
import type { Role } from "@/config/roles";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession } from "@/features/auth/cookie";
import { servedOverHttps } from "@/features/tenant/urls";
import { usableAuthSecret } from "@/features/admin/environment";
import { getViewer } from "@/features/auth/session";
import { getDb, hasDatabase } from "@/lib/db/client";
import { saveSessionEnded } from "@/lib/db/sessions";

/**
 * Send login cookies over https only. COOKIE_SECURE=true forces it; a public https scheme turns it
 * on by itself (APP_ORIGIN, or the older PUBLIC_SCHEME), so a production box cannot end up sending sessions in the clear because one of
 * two env vars was forgotten.
 */
export function secureCookies(): boolean {
  return process.env.COOKIE_SECURE === "true" || servedOverHttps();
}

export type SessionUser = { id: string; name: string; handle: string | null; role: string };

export async function issueSession(companyId: string, slug: string, user: SessionUser): Promise<void> {
  // Never sign with the .env.example placeholder on a public box (features/admin/environment.ts).
  const secret = usableAuthSecret(process.env.AUTH_SECRET);
  if (!secret) throw new Error("AUTH_SECRET is not configured, or is still a placeholder or shorter than 32 characters");
  const company = await getDb().company.findUniqueOrThrow({ where: { id: companyId }, select: { sessionEpoch: true } });

  const token = signSession(
    {
      v: 1,
      cid: companyId,
      slug,
      uid: user.id,
      name: user.name,
      handle: user.handle,
      role: user.role as Role,
      ep: company.sessionEpoch,
      exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    },
    secret,
  );

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // Scoped to this exact host, never ".<root>" - otherwise one company's subdomain could read
    // another's cookie, which is the isolation we are claiming.
    path: "/",
    secure: secureCookies(),
    maxAge: SESSION_TTL_SECONDS,
  });
}

/**
 * Ends the session of this browser on the server, so a copied cookie stops too, and drops the cookie. The person's sign-ins on other
 * devices go on. Only a valid cookie is written down: nobody can fill the table with made-up ones.
 */
export async function clearSession(): Promise<void> {
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  if (raw && hasDatabase() && (await getViewer())) {
    // The cookie goes either way; a failed write leaves a copy its 8 h expiry.
    await saveSessionEnded(raw, SESSION_TTL_SECONDS).catch((err) => console.warn("[auth] sign-out not stored -", err instanceof Error ? err.message : err));
  }
  (await cookies()).delete(SESSION_COOKIE);
}
