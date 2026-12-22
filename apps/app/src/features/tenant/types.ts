// A company and its people as the app has always used them, from the demo table or from Postgres (lib/db/companies.ts).
import type { Role } from "@/config/roles";

export type DemoUser = { id: string; name: string; email: string; role: Role; dept: string; handle?: string };
// `stage` is set for a company out of Postgres; the built-in table has none, which means "demo".
export type DemoCompany = { slug: string; name: string; mark: string; anonymousHandles: boolean; users: DemoUser[]; stage?: string };
