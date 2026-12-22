// People's mail preferences per template ("*" for all), docs/adr/0004-webhook-and-outbox.md. Per company.
import { getDb } from "@/lib/db/client";
import { readAll } from "@/lib/db/paged";

export type PrefRow = { userId: string; template: string; on: boolean };

/** The stored preferences of these users in this company. */
export async function prefsOf(companyId: string, userIds: string[]): Promise<PrefRow[]> {
  if (userIds.length === 0) return [];
  return readAll(
    (page) => getDb().notifyPreference.findMany({
      where: { companyId, userId: { in: userIds } },
      select: { userId: true, template: true, on: true },
      orderBy: [{ userId: "asc" }, { template: "asc" }],
      ...page,
    }),
    (r: PrefRow) => ({ companyId_userId_template: { companyId, userId: r.userId, template: r.template } }),
  );
}

/** Every stored preference of these companies, by company: one read for all of them, in prefsOf's order. */
export async function prefsByCompany(companyIds: string[]): Promise<Map<string, PrefRow[]>> {
  const out = new Map<string, PrefRow[]>(companyIds.map((id) => [id, []]));
  if (companyIds.length === 0) return out;
  const rows = await readAll(
    (page) => getDb().notifyPreference.findMany({
      where: { companyId: { in: companyIds } },
      select: { companyId: true, userId: true, template: true, on: true },
      orderBy: [{ companyId: "asc" }, { userId: "asc" }, { template: "asc" }],
      ...page,
    }),
    (r: PrefRow & { companyId: string }) => ({ companyId_userId_template: { companyId: r.companyId, userId: r.userId, template: r.template } }),
  );
  for (const { companyId, ...r } of rows) out.get(companyId)?.push(r);
  return out;
}

/** Set one preference; saving again replaces it. */
export async function setPref(companyId: string, userId: string, template: string, on: boolean): Promise<void> {
  await getDb().notifyPreference.upsert({
    where: { companyId_userId_template: { companyId, userId, template } },
    create: { companyId, userId, template, on },
    update: { on },
  });
}
