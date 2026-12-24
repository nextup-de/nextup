// A structure import finds its members by email in one read and creates the new ones in one insert. What it stores
// must be what writing them one by one gave: a member found whatever the case of the address, a repeated address
// created once and changed by its later row, and a new member seated.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Plan } from "@/features/api/structure-csv";
import { templateWrites } from "@/features/demo/content";
import { toSeedJson } from "@/features/company/parse";
import { getDb } from "@/lib/db/client";
import { applyStructureCsv } from "@/lib/db/structure-csv";
import { writeStructure } from "@/lib/db/structure-writes";

const db = getDb();
const SLUG = "csv-batch";
const ids: Record<string, string> = {};

beforeAll(async () => {
  await db.company.deleteMany({ where: { slug: SLUG } });
  const writes = templateWrites("demo", () => crypto.randomUUID());
  ids[SLUG] = (await db.company.create({ data: { slug: SLUG, name: SLUG, seedJson: toSeedJson(writes.seedJson) as object } })).id;
  await writeStructure(ids[SLUG], writes, "test");
});

afterAll(async () => {
  await db.company.deleteMany({ where: { slug: SLUG } });
});

describe("applyStructureCsv, many members at once", () => {
  it("finds, creates, repeats and seats the members as one by one did", async () => {
    const companyId = ids["csv-batch"];
    await db.user.create({ data: { companyId, name: "Old Mia", email: "Mia@CSV.example", role: "employee", dept: "Ops" } });
    const role = await db.orgRole.findFirstOrThrow({ where: { companyId }, orderBy: { sort: "asc" }, select: { title: true, orgUnit: { select: { key: true } } } });
    const seat = { unitKey: role.orgUnit.key, title: role.title };
    const member = (line: number, name: string, email: string, op: "add" | "change", withSeat = false) =>
      ({ op, line, name, email, dept: "Ops", role: "employee", locale: null, seat: withSeat ? seat : null });
    const plan: Plan = {
      units: [], roles: [], routes: [],
      members: [
        member(2, "Mia Neu", "mia@csv.example", "change"),
        member(3, "Noah", "noah@csv.example", "add", true),
        member(4, "Ola", "ola@csv.example", "add"),
        member(5, "Ola Zwei", "OLA@csv.example", "add"),
      ],
      same: { units: 0, roles: 0, members: 0, routes: 0 }, ignored: {}, rows: {},
    };
    const applied = await applyStructureCsv(companyId, plan, "test");
    expect(applied.members).toEqual({ added: 3, changed: 1 });
    const rows = await db.user.findMany({ where: { companyId }, orderBy: { email: "asc" }, select: { id: true, name: true, email: true } });
    expect(rows.map((r) => [r.email, r.name])).toEqual([
      ["Mia@CSV.example", "Mia Neu"],
      ["noah@csv.example", "Noah"],
      ["ola@csv.example", "Ola Zwei"],
    ]);
    const noah = rows.find((r) => r.email === "noah@csv.example")!;
    expect(await db.orgRoleHolder.count({ where: { companyId, userId: noah.id } })).toBe(1);
  });
});
