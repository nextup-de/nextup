// Writes a company's structure (units, roles, holders, routes, goals, rules) into its tables, and
// backfills companies stored before the tables existed (docs/COMPANY_KNOWLEDGE.md).
import { isSeed } from "@/features/company/parse";
import { rowsFromSeed } from "@/features/knowledge";
import type { Knowledge } from "@/features/knowledge/types";
import type { CompanyRules } from "@/features/knowledge/rules";
import { getDb } from "./client";
import { replaceKnowledge } from "./knowledge";
import { saveCompanyRules } from "./rules";

/** Knowledge always; rules only when given (an empty company keeps the defaults by having no rows). */
export async function writeStructure(
  companyId: string,
  input: { knowledge: Knowledge; rules: CompanyRules | null },
  by: string | null,
): Promise<void> {
  await replaceKnowledge(companyId, input.knowledge, by);
  if (input.rules) await saveCompanyRules(companyId, input.rules, by);
}

/**
 * For every company with no OrgUnit row whose stored seed has at least one dept, write the seed's
 * structure as rows. No rules and no goals. A second run finds units and writes nothing.
 */
export async function backfillStructure(): Promise<{ slug: string; line: string }[]> {
  const db = getDb();
  // small table: the companies of one stack
  const companies = await db.company.findMany({ select: { id: true, slug: true, seedJson: true }, orderBy: { slug: "asc" } });
  // Which of them have units, in one read: writing one company's structure below never gives another one units.
  const withUnits = new Set(
    (await db.orgUnit.groupBy({ by: ["companyId"], where: { companyId: { in: companies.map((c) => c.id) } } })).map((g) => g.companyId),
  );
  const out: { slug: string; line: string }[] = [];
  for (const c of companies) {
    const skip = { slug: c.slug, line: `${c.slug}: left as it is` };
    if (!isSeed(c.seedJson) || c.seedJson.depts.length === 0) { out.push(skip); continue; }
    if (withUnits.has(c.id)) { out.push(skip); continue; }
    const k = rowsFromSeed(c.seedJson, [], () => crypto.randomUUID());
    await replaceKnowledge(c.id, k, "backfill");
    out.push({ slug: c.slug, line: `${c.slug}: wrote ${k.units.length} units, ${k.roles.length} roles, ${k.rules.length} rules` });
  }
  return out;
}
