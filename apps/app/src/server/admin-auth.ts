// Is this browser signed in to the admin console? Read by every /admin page, the console guard and the
// admin server actions. Not a "use server" module: nothing in the browser calls it.
import { cookies } from "next/headers";
import { usableAuthSecret } from "@/features/admin/environment";
import { ADMIN_COOKIE, adminIssuedAt } from "@/features/auth/cookie";
import { loadAdminRevokedAt } from "@/lib/db/admin-revocation";
import { hasDatabase } from "@/lib/db/client";
import { adminSessionOpen } from "@/server/admin-session";

// The admin cookie is stateless (signed, 8 h), so deleting it only logs out THIS browser. Logging
// out also moves this watermark: every admin cookie issued before it stops working, a copied cookie
// included, also after a restart (lib/db/admin-revocation.ts). The copy in memory is for a stack
// without a database, and keeps the sign-out good when the database does not take the write.
const adminRevocation = globalThis as unknown as { __nextupAdminRevokedAt?: number };

/** The latest sign-out, in unix seconds. Throws when the database cannot say. */
async function revokedAt(): Promise<number | null> {
  const stored = hasDatabase() ? await loadAdminRevokedAt() : null;
  const here = adminRevocation.__nextupAdminRevokedAt ?? null;
  return stored === null ? here : here === null ? stored : Math.max(stored, here);
}

export async function isAdmin(): Promise<boolean> {
  // Not the placeholder on a public box: anyone could sign an admin cookie with it.
  const secret = usableAuthSecret(process.env.AUTH_SECRET);
  if (!secret) return false;
  const issued = adminIssuedAt((await cookies()).get(ADMIN_COOKIE)?.value, secret);
  if (issued === null) return false;
  // A sign-out nobody can read may be one that ended this cookie: closed, like a stack that cannot read its company.
  const latest = await revokedAt().catch((err) => {
    console.warn("[admin] sign-out watermark unreadable -", err instanceof Error ? err.message : err);
    return Infinity;
  });
  if (latest !== null && issued < latest) return false;
  return adminSessionOpen();
}

/** Move this process's sign-out watermark (unix seconds); server/actions/admin.ts stores it too. */
export function noteAdminSignOut(at: number): void {
  adminRevocation.__nextupAdminRevokedAt = at;
}
