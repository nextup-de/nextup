// What /admin shows when there is no database answering.
//
// The rest of the app already falls back to the built-in acme tenant (features/demo, orDemo), so
// /admin used to be the one surface that went blank - a demo visitor clicked it and got a stack
// trace in prose. These rows fill it with the same demo company the dashboard runs on, so the
// screen is complete and the page says plainly, once, that this is not the real database.
//
// Nothing here is writable: creating, issuing codes and deleting all need Postgres. The page hides
// those controls in demo mode rather than offering buttons that answer with an error.
import { SEED } from "@/features/demo/seed";
import { DEMO_COMPANIES } from "@/features/tenant/demo-companies";
import { companyUrl } from "@/features/tenant/urls";
import type { CompanyRow } from "./rows";

const DAY_MS = 24 * 60 * 60 * 1000;

function daysAgo(days: number): string {
  return new Date(Date.now() - days * DAY_MS).toISOString();
}

/** Every event the acme seed carries - the same number the case list shows once it is in Postgres. */
function seedEventCount(): number {
  return SEED.cases.reduce((n, c) => n + 1 + (c.seedEvents?.length ?? 0), 0);
}

/** The demo tenants, as company rows. Only tenants that really resolve, so the links work. */
export function demoCompanies(): CompanyRow[] {
  return DEMO_COMPANIES.map((c, i) => ({
    id: `demo-${c.slug}`,
    slug: c.slug,
    name: c.name,
    stage: "demo",
    people: c.users.length,
    events: c.slug === "acme" ? seedEventCount() : 0,
    url: companyUrl(c.slug),
    createdAt: daysAgo(42 + i),
    entraTenantId: null,
    microsoftCallback: `${companyUrl(c.slug)}/login/microsoft/callback`,
    persons: c.users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      codeIssuedAt: null,
      microsoft: false,
      active: true,
      isStackAdmin: false,
      hasTotp: false,
    })),
  }));
}
