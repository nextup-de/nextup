// A directory page writes many people at once: the new ones in one insert, the managers in one update per manager.
// What it stores must be what writing them one by one gave: each new person's row and manager (also a manager who is
// new on the same page) and a SCIM link for each new person.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { DirectoryEntry, DirectoryPage } from "@nextup/contracts/public";
import { templateWrites } from "@/features/demo/content";
import { toSeedJson } from "@/features/company/parse";
import { SCIM_LINK_ISSUER } from "@/features/identity";
import { getDb } from "@/lib/db/client";
import { writeStructure } from "@/lib/db/structure-writes";
import { applyDirectoryDelta } from "@/server/directory/apply";

const db = getDb();
const SLUGS = ["dir-batch", "dir-batch-scim"];
const ids: Record<string, string> = {};

const entry = (o: Partial<DirectoryEntry> & { externalId: string }): DirectoryEntry => ({
  displayName: o.externalId, email: o.externalId + "@dir-batch.example", department: "Engineering", jobTitle: null,
  managerExternalId: null, groupExternalIds: [], active: true, ...o,
});
const page = (entries: DirectoryEntry[]): DirectoryPage => ({ entries, groups: [], removedExternalIds: [], nextCursor: null });

async function company(slug: string): Promise<string> {
  const writes = templateWrites("demo", () => crypto.randomUUID());
  const id = (await db.company.create({ data: { slug, name: slug, seedJson: toSeedJson(writes.seedJson) as object } })).id;
  await writeStructure(id, writes, "test");
  return id;
}

beforeAll(async () => {
  await db.company.deleteMany({ where: { slug: { in: SLUGS } } });
  for (const slug of SLUGS) ids[slug] = await company(slug);
  ids.boss = (await db.user.create({ data: { companyId: ids["dir-batch"], name: "boss", email: "boss@dir-batch.example", role: "leader", dept: "ENG", entraOid: "boss" } })).id;
});

afterAll(async () => {
  await db.company.deleteMany({ where: { slug: { in: SLUGS } } });
});

const people = (companyId: string) =>
  db.user.findMany({ where: { companyId }, orderBy: { email: "asc" }, select: { id: true, name: true, email: true, dept: true, managerId: true, entraOid: true, active: true } });

describe("applyDirectoryDelta, many new people at once", () => {
  it("creates each, sets each manager (a new one too) and keeps the counts", async () => {
    const companyId = ids["dir-batch"];
    const counts = await applyDirectoryDelta(companyId, "graph", page([
      entry({ externalId: "lead", displayName: "Lea Lead", managerExternalId: "boss" }),
      entry({ externalId: "dev1", displayName: "Dev One", managerExternalId: "lead" }),
      entry({ externalId: "dev2", displayName: "Dev Two", managerExternalId: "lead" }),
      entry({ externalId: "solo", displayName: "Solo" }),
      entry({ externalId: "boss", email: "boss@dir-batch.example", displayName: "boss", managerExternalId: "solo" }),
    ]));
    expect(counts).toMatchObject({ added: 4, deactivated: 0 });
    const rows = await people(companyId);
    const by = (email: string) => rows.find((r) => r.email === email)!;
    const lead = by("lead@dir-batch.example");
    expect(lead).toMatchObject({ name: "Lea Lead", entraOid: "lead", dept: "ENG", active: true, managerId: ids.boss });
    expect(by("dev1@dir-batch.example")).toMatchObject({ name: "Dev One", entraOid: "dev1", managerId: lead.id });
    expect(by("dev2@dir-batch.example")).toMatchObject({ name: "Dev Two", entraOid: "dev2", managerId: lead.id });
    expect(by("solo@dir-batch.example")).toMatchObject({ entraOid: "solo", managerId: null });
    expect(by("boss@dir-batch.example").managerId).toBe(by("solo@dir-batch.example").id);
    expect(new Set(rows.map((r) => r.id)).size).toBe(5);

    // The same page again changes nothing.
    const again = await applyDirectoryDelta(companyId, "graph", page([
      entry({ externalId: "lead", displayName: "Lea Lead", managerExternalId: "boss" }),
      entry({ externalId: "dev1", displayName: "Dev One", managerExternalId: "lead" }),
      entry({ externalId: "dev2", displayName: "Dev Two", managerExternalId: "lead" }),
      entry({ externalId: "solo", displayName: "Solo" }),
      entry({ externalId: "boss", email: "boss@dir-batch.example", displayName: "boss", managerExternalId: "solo" }),
    ]));
    expect(again).toMatchObject({ added: 0, updated: 0 });
  });

  it("links every new SCIM person to its own subject", async () => {
    const companyId = ids["dir-batch-scim"];
    await applyDirectoryDelta(companyId, "scim", page([
      entry({ externalId: "s-1", email: "one@dir-batch.example" }),
      entry({ externalId: "s-2", email: "two@dir-batch.example", managerExternalId: "s-1" }),
      entry({ externalId: "s-3", email: "three@dir-batch.example" }),
    ]));
    const rows = await people(companyId);
    const links = await db.externalIdentity.findMany({ where: { companyId, provider: "scim", issuer: SCIM_LINK_ISSUER }, select: { userId: true, subject: true } });
    const subjectOf = new Map(links.map((l) => [l.userId, l.subject]));
    expect(rows.map((r) => [r.email, subjectOf.get(r.id)])).toEqual([
      ["one@dir-batch.example", "s-1"],
      ["three@dir-batch.example", "s-3"],
      ["two@dir-batch.example", "s-2"],
    ]);
    expect(rows.find((r) => r.email === "two@dir-batch.example")!.managerId).toBe(rows.find((r) => r.email === "one@dir-batch.example")!.id);
  });
});
