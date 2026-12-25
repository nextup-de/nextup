// Set and read the admin cookie. Shared by the admin code and by "Continue with Microsoft", so
// there is exactly one place that decides what an admin session looks like.
//
// Not a "use server" module: in one, every export is a public action anyone can call by id, and
// issueAdminSession would then hand out admin cookies to anybody.
import { cache } from "react";
import { cookies } from "next/headers";
import { ADMIN_COOKIE, ADMIN_TTL_SECONDS, adminBreakGlass, adminBy, adminUserId, adminVia, signAdmin, type AdminVia } from "@/features/auth/cookie";
import { BREAK_GLASS_BY, windowOpen } from "@/features/admin/break-glass";
import { usableAuthSecret } from "@/features/admin/environment";
import { grantActive } from "@/features/admin/support-code";
import { singleCompany } from "@/features/tenant/urls";
import { getDb, hasDatabase } from "@/lib/db/client";
import { companyBySlug } from "@/lib/db/companies";
import { readBreakGlassWindow } from "@/server/break-glass-window";
import { secureCookies } from "@/server/issue-session";

/**
 * Unlock /admin in this browser. `by` is the Microsoft sign-in name when there is one; with the
 * shared admin code there is nobody to name.
 *
 * lax, not strict: "Continue with Microsoft" comes back from login.microsoftonline.com, so the first
 * /admin request after the sign-in is cross-site. A strict cookie would stay at home on that request
 * and /admin would show the login page again until a reload. Lax still keeps the cookie off
 * cross-site POSTs, so a server action cannot be triggered from another site (Next.js also checks
 * the Origin), and the only cross-site GETs under /admin are page reads and an export that
 * downloads into the admin's own browser - the same rule the app session cookie lives with.
 */
export async function issueAdminSession(by?: string, breakGlass = false, via?: AdminVia, expiresAt?: Date, userId?: string): Promise<void> {
  const secret = usableAuthSecret(process.env.AUTH_SECRET);
  if (!secret) throw new Error("AUTH_SECRET is not configured, or is still the .env.example placeholder");
  const now = Math.floor(Date.now() / 1000);
  // A support session ends with its grant, never later than the usual admin lifetime.
  const exp = expiresAt ? Math.min(Math.floor(expiresAt.getTime() / 1000), now + ADMIN_TTL_SECONDS) : now + ADMIN_TTL_SECONDS;
  (await cookies()).set(ADMIN_COOKIE, signAdmin(exp, secret, by, breakGlass, via ?? (breakGlass ? "break-glass" : undefined), userId), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: secureCookies(),
    maxAge: Math.max(exp - now, 1),
  });
}

/** A support session carries its grant id as `by`, so a new grant ends the old session. */
const SUPPORT_BY = "support:";

/** The window this break-glass session was opened with (its openedAt), or null (shared code, or not break-glass). */
async function breakGlassOpenedAt(): Promise<string | null> {
  const secret = usableAuthSecret(process.env.AUTH_SECRET);
  const by = secret ? adminBy((await cookies()).get(ADMIN_COOKIE)?.value, secret) : null;
  return by?.startsWith(BREAK_GLASS_BY) ? by.slice(BREAK_GLASS_BY.length) : null;
}

/** Who is signed in to /admin with Microsoft, or null (admin code, support, or nobody). */
export async function adminActor(): Promise<string | null> {
  const secret = usableAuthSecret(process.env.AUTH_SECRET);
  const by = secret ? adminBy((await cookies()).get(ADMIN_COOKIE)?.value, secret) : null;
  return by && !by.startsWith(SUPPORT_BY) && !by.startsWith(BREAK_GLASS_BY) ? by : null;
}

/** The support grant this session was opened with, or null (not a support session). */
export async function supportGrantId(): Promise<string | null> {
  const secret = usableAuthSecret(process.env.AUTH_SECRET);
  const raw = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!secret || adminVia(raw, secret) !== "support") return null;
  const by = adminBy(raw, secret);
  return by?.startsWith(SUPPORT_BY) ? by.slice(SUPPORT_BY.length) : null;
}

/** The `by` value of a support session for this grant. */
export const supportBy = (grantId: string) => SUPPORT_BY + grantId;

/** True when this /admin session was opened with the shared code (the layout shows a banner). */
export async function adminBreakGlassActive(): Promise<boolean> {
  const secret = usableAuthSecret(process.env.AUTH_SECRET);
  return secret ? adminBreakGlass((await cookies()).get(ADMIN_COOKIE)?.value, secret) : false;
}

/** How this /admin session was opened, or null without a valid admin cookie. */
export async function adminWayIn(): Promise<AdminVia | null> {
  const secret = usableAuthSecret(process.env.AUTH_SECRET);
  return secret ? adminVia((await cookies()).get(ADMIN_COOKIE)?.value, secret) : null;
}

/** Drops the admin cookie. A page render may not write cookies; the refusal stands either way. */
async function clearAdminCookie(): Promise<void> {
  try {
    (await cookies()).delete(ADMIN_COOKIE);
  } catch {
    /* read-only context */
  }
}

/**
 * Is this person an active stack admin of this stack's own company right now? One row by its primary key. The pages, layouts and
 * guards of one page view all ask, so React's cache keeps the answer for that view; the next request asks again. A database that cannot
 * say counts as no.
 */
const stackAdminNow = cache(async (userId: string): Promise<boolean> => {
  const own = singleCompany();
  if (own === null || !hasDatabase()) return false;
  try {
    const company = await companyBySlug(own, { id: true });
    return company !== null && (await getDb().user.count({ where: { id: userId, companyId: company.id, active: true, isStackAdmin: true } })) > 0;
  } catch (err) {
    console.warn("[admin] stack admin unreadable -", err instanceof Error ? err.message : err);
    return false;
  }
});

/** The personal sign-in of a stack admin holds while they are one. A cookie without a user id is from before it was recorded: sign in once more. */
async function personalSessionOpen(): Promise<boolean> {
  const secret = usableAuthSecret(process.env.AUTH_SECRET);
  const userId = secret ? adminUserId((await cookies()).get(ADMIN_COOKIE)?.value, secret) : null;
  return userId !== null && (await stackAdminNow(userId));
}

/**
 * A signed cookie says how someone came in, not that they may still be here. A support session lives
 * only as long as its grant: revoked, expired or replaced ends it. On a real stage a break-glass session
 * lives only as long as the customer's window: closed, expired or replaced (another openedAt) ends it. A
 * demo company's shared-code session is the cookie alone. A stack admin's personal sign-in lives only while they are an active
 * stack admin. A sign-in with Microsoft is the cookie alone for its 8 hours: the role is the customer's, in Entra, and nothing here knows it changed.
 * isAdmin() asks this, so "End now" stops reads and writes at once, also in a tab that is still open.
 */
export async function adminSessionOpen(): Promise<boolean> {
  const via = await adminWayIn();
  if (via === "stack-admin") return personalSessionOpen();
  if (via !== "support" && via !== "break-glass") return true;
  const own = singleCompany();
  const company = own && hasDatabase() ? await companyBySlug(own, { id: true, stage: true }) : null;
  if (via === "support") {
    const id = await supportGrantId();
    const grant = id && company ? await getDb().supportGrant.findFirst({ where: { id, companyId: company.id } }) : null;
    return Boolean(grant && grant.companyId === company?.id && grantActive(grant, new Date()));
  }
  // The same rule as adminSignIn: a stack company that cannot be read counts as not demo - fail closed.
  if (own === null || company?.stage === "demo") return true;
  const window = await readBreakGlassWindow();
  if (windowOpen(window, new Date()) && (await breakGlassOpenedAt()) === window.openedAt.toISOString()) return true;
  await clearAdminCookie();
  return false;
}
