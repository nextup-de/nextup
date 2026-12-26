// Demo tenants until there is a database. "Company-specific" = the [company] URL segment + this table.
import type { DemoCompany } from "@/features/tenant/types";

export const DEMO_COMPANIES: DemoCompany[] = [
  {
    slug: "acme",
    name: "Acme Maschinenbau GmbH",
    mark: "A",
    anonymousHandles: true,
    users: [
      { id: "u1", name: "B. Hartmann", email: "b.hartmann@acme.example", role: "manager", dept: "Betriebsleitung" },
      { id: "u2", name: "T. Vogel", email: "t.vogel@acme.example", role: "leader", dept: "Production" },
      // The other two desk holders from seed.ts LEADERS. Without them as people the dev panel's
      // "inbox of" switch has nobody to become once the company lives in the database.
      { id: "u4", name: "M. Roth", email: "m.roth@acme.example", role: "leader", dept: "Engineering" },
      { id: "u5", name: "H. Sander", email: "h.sander@acme.example", role: "leader", dept: "Quality" },
      { id: "u3", name: "J. Schmidt", email: "j.schmidt@acme.example", role: "member", dept: "Production, Line 3", handle: "Anonymous #4471" },
    ],
  },
];
