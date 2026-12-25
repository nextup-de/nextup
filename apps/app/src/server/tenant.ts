// Resolve a company from its slug (the [company] URL segment) or from a work email.
//
// Backed by Postgres when DATABASE_URL is set, and by the built-in demo table when it is not.
// The fallback is not a convenience: `next build` and `npm test` run with no database, so this
// has to work without one - and it keeps `npm run dev` usable before anyone runs a migration.
import { orDemo } from "@/lib/db/client";
import { companyPeople, companyPerson, findCompanyByEmailDomain, findCompanyBySlug } from "@/lib/db/companies";
import { DEMO_COMPANIES } from "@/features/tenant/demo-companies";
import type { DemoCompany, DemoUser } from "@/features/tenant/types";

/** A company without its people (`peopleOf`). `id`: set for a company out of Postgres; the built-in table has none. */
export type Tenant = Omit<DemoCompany, "users"> & { id?: string };

const demoTenant = (c: DemoCompany | undefined): Tenant | null => {
  if (!c) return null;
  const { users, ...tenant } = c;
  void users;
  return tenant;
};

export async function findTenant(slug: string): Promise<Tenant | null> {
  return orDemo(
    () => findCompanyBySlug(slug),
    () => demoTenant(DEMO_COMPANIES.find((c) => c.slug === slug)),
  );
}

export async function findTenantByEmail(email: string): Promise<Tenant | null> {
  return orDemo(
    () => findCompanyByEmailDomain(email),
    () => {
      const domain = email.split("@")[1];
      if (!domain) return null;
      return demoTenant(DEMO_COMPANIES.find((c) => c.users.some((u) => u.email.endsWith("@" + domain))));
    },
  );
}

/** The people of a demo company from the built-in table; none for a company it does not have. */
const demoPeople = (slug: string): DemoUser[] => DEMO_COMPANIES.find((c) => c.slug === slug)?.users ?? [];

/**
 * Everybody of this company, by name. A company out of Postgres never falls back to the built-in table: the names are what the
 * redaction takes out of a text before a model gets it, so a failed read must stop the call and not leave the names in.
 */
export async function peopleOf(tenant: Tenant): Promise<DemoUser[]> {
  return tenant.id === undefined ? demoPeople(tenant.slug) : companyPeople(tenant.id);
}

/** One person of this company, or null. */
export async function personOf(tenant: Tenant, userId: string): Promise<DemoUser | null> {
  return tenant.id === undefined ? demoPeople(tenant.slug).find((u) => u.id === userId) ?? null : companyPerson(tenant.id, userId);
}
