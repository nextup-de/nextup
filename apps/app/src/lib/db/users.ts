// Who is who in a company, for the pages that show a name next to an id (settings, history rows, pickers). Every
// read names the company, so an id of another company never yields a name.
import { getDb } from "./client";
import { memo } from "./company-memo";
import { byId, readAll } from "./paged";

/** The names of these people of the company, by user id. Empty and repeated ids are skipped; no ids, no query. */
export async function userNames(companyId: string, ids: Iterable<string | null | undefined>): Promise<Map<string, string>> {
  const wanted = [...new Set([...ids].filter((x): x is string => Boolean(x)))];
  if (wanted.length === 0) return new Map();
  // bounded: the ids given
  const rows = await getDb().user.findMany({ where: { companyId, id: { in: wanted } }, select: { id: true, name: true } });
  return new Map(rows.map((u) => [u.id, u.name]));
}

/** The company's active people, A to Z: whom a settings picker offers. */
export function activeUsers(companyId: string): Promise<{ id: string; name: string }[]> {
  return readAll((page) => getDb().user.findMany({ where: { companyId, active: true }, select: { id: true, name: true }, orderBy: [{ name: "asc" }, { id: "asc" }], ...page }), byId);
}

/** The people of the company who have left, by id: an idea they raised by name says so. */
export function leaversOf(companyId: string): Promise<{ id: string }[]> {
  const where = { companyId, active: false };
  return memo("leavers", companyId, () => readAll((page) => getDb().user.findMany({ where, select: { id: true }, orderBy: { id: "asc" }, ...page }), byId));
}
