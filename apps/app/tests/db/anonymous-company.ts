// A company for the tests of anonymous ids: a member who raises under a handle and by name, has a seat, says something about somebody
// else's idea and joins a project by name; a colleague, the leader above the seat, a leader who is not, and a manager.
// Everything is written through appendEventAction, so the log is what the app would store. The caller mocks the session with `asViewer`.
import type { Viewer } from "@/features/auth/session";
import type { CaseEvent, EventLog, EventPayload } from "@/features/cases/events";
import { EMPTY_SEED } from "@/features/company/empty";
import { toSeedJson } from "@/features/company/parse";
import type { Seed, SeedCase } from "@/features/company/types";
import type { SeedProject } from "@/features/projects/types";
import { getDb } from "@/lib/db/client";

export const HANDLE = "Anonymous #4471";
export const NAME = "Jonas Schmidt";
export type Who = "jonas" | "kim" | "dana" | "lars" | "mira";
const PEOPLE: Record<Who, { name: string; handle: string | null; role: Viewer["role"] }> = {
  jonas: { name: NAME, handle: HANDLE, role: "member" },
  kim: { name: "Kim Weber", handle: "Anonymous #5512", role: "member" },
  dana: { name: "Dana Vogel", handle: null, role: "leader" },
  lars: { name: "Lars Sander", handle: null, role: "leader" },
  mira: { name: "Mira Hartmann", handle: null, role: "manager" },
};
export const OTHERS = ["kim", "dana", "lars", "mira"] as const;

export type Company = { slug: string; id: string; user: Record<Who, string>; seat: Record<Exclude<Who, "kim">, string> };
export type Received = { log: EventLog; seed: Seed; people: unknown; cases: { events: CaseEvent[]; seedCase: SeedCase | null; seedProjects: SeedProject[] }[] };

export const viewerOf = (co: Company, who: Who): Viewer => ({ userId: co.user[who], companyId: co.id, companySlug: co.slug, ...PEOPLE[who], epoch: 0, issuedAt: 0 });

export async function makeCompany(slug: string): Promise<Company> {
  const db = getDb();
  await db.company.deleteMany({ where: { slug } });
  const id = (await db.company.create({ data: { slug, name: "Anon", stage: "pilot", seedJson: toSeedJson(EMPTY_SEED) as object } })).id;
  const co: Company = { slug, id, user: { jonas: "", kim: "", dana: "", lars: "", mira: "" }, seat: { jonas: "", dana: "", lars: "", mira: "" } };
  const unit = (await db.orgUnit.create({ data: { companyId: id, key: "PRD", name: "Production" } })).id;
  for (const who of Object.keys(PEOPLE) as Who[]) {
    co.user[who] = (await db.user.create({ data: { companyId: id, ...PEOPLE[who], email: `${who}@${slug}.example`, dept: "" } })).id;
  }
  const seat = async (who: keyof Company["seat"], title: string, reportsToId: string | null) => {
    const role = await db.orgRole.create({ data: { companyId: id, orgUnitId: unit, title, reportsToId } });
    const data = { companyId: id, roleId: role.id, name: PEOPLE[who].name, userId: co.user[who] };
    co.seat[who] = (await db.orgRoleHolder.create({ data })).id;
    return role.id;
  };
  const top = await seat("mira", "Plant manager", null);
  const lead = await seat("dana", "Shift lead", top);
  const other = await seat("lars", "Quality lead", top);
  await seat("jonas", "Line technician", lead);
  await db.routingRule.create({ data: { companyId: id, key: "r-quality", type: "Quality", keywords: ["quality"], ownerRoleId: other, sort: 0 } });
  await db.featureFlag.createMany({ data: ["discussion", "projects"].map((key) => ({ companyId: id, key, enabled: true, updatedAt: new Date() })) });
  return co;
}

export const raise = (title: string, extra: EventPayload = {}): EventPayload =>
  ({ title, body: title, routeId: "r-quality", assignee: "Quality lead", fromDept: "PRD", kind: "idea", ...extra });
