// The tenant guard (src/lib/db/scope.ts) refuses a query on a tenant table that names no company, in tests too. A test that
// really means every company - "nothing was written anywhere", or emptying a table between tests - says so with these.
import { getDb } from "@/lib/db/client";

/** `{ companyId: { in: <every company's id> } }`: for a count or a delete across every company. */
export async function everyCompany(): Promise<{ companyId: { in: string[] } }> {
  const ids = (await getDb().company.findMany({ select: { id: true } })).map((c) => c.id);
  return { companyId: { in: ids } };
}

/** The tenant tables a test empties outright. Rows of a company already deleted go too (SupportGrant has no foreign key). */
type Wiped = "SupportGrant" | "OutboxMessage" | "AuditEvent" | "AuditExportRun";

/** Empties a tenant table between tests: every company's rows. */
export async function wipe(table: Wiped): Promise<void> {
  await getDb().$executeRawUnsafe(`DELETE FROM "${table}"`);
}
