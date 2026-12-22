// Who the company settings may not change: an IT console admin (User.isStackAdmin). The console takes a personal login
// code and an authenticator code, so a manager who could renew the one and clear the other could sign in as the admin
// (review of 22 Dec 2026). Their code and second factor are renewed in the console only, also their
// own; for their role, email or leaving, the console takes their access away first.
// Not a "use server" module: a helper the settings actions call after their own guard.
import { getDb } from "@/lib/db/client";

/** Whether this person of the company is a console admin, active or not: an inactive one may come back. */
export async function isConsoleAdmin(companyId: string, userId: string): Promise<boolean> {
  return (await getDb().user.count({ where: { id: userId, companyId, isStackAdmin: true } })) > 0;
}
