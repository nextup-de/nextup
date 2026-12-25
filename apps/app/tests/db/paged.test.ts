// readAll pages through a real table with Prisma's cursor: with a page smaller than the table it must give the rows
// one findMany gives, in the same order, also when the order is not the key (ties broken by id) and for a key of two
// columns.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EMPTY_SEED } from "@/features/company/empty";
import { toSeedJson } from "@/features/company/parse";
import { getDb } from "@/lib/db/client";
import { byId, readAll } from "@/lib/db/paged";

const db = getDb();
let companyId = "";

beforeAll(async () => {
  await db.company.deleteMany({ where: { slug: "paged-read" } });
  companyId = (await db.company.create({ data: { slug: "paged-read", name: "Paged Read", stage: "pilot", seedJson: toSeedJson(EMPTY_SEED) as object } })).id;
  // Names repeat, so ordering by name alone has ties.
  await db.user.createMany({ data: Array.from({ length: 23 }, (_, i) => ({ companyId, name: `P${i % 5}`, email: `p${i}@paged.test`, role: "member" })) });
  await db.notifyPreference.createMany({ data: Array.from({ length: 11 }, (_, i) => ({ companyId, userId: `u${String(i).padStart(2, "0")}`, template: "digest", on: i % 2 === 0 })) });
});

afterAll(async () => {
  await db.company.deleteMany({ where: { id: companyId } });
});

describe("readAll", () => {
  it("gives what one findMany gives, ordered by a column with ties", async () => {
    const orderBy = [{ name: "asc" as const }, { id: "asc" as const }];
    const whole = await db.user.findMany({ where: { companyId }, orderBy, select: { id: true, name: true } });
    const paged = await readAll((page) => db.user.findMany({ where: { companyId }, orderBy, select: { id: true, name: true }, ...page }), byId, 4);
    expect(whole).toHaveLength(23);
    expect(paged).toEqual(whole);
  });

  it("pages a table whose key has two columns", async () => {
    const orderBy = [{ userId: "asc" as const }, { template: "asc" as const }];
    const whole = await db.notifyPreference.findMany({ where: { companyId }, orderBy, select: { userId: true, template: true, on: true } });
    const paged = await readAll(
      (page) => db.notifyPreference.findMany({ where: { companyId }, orderBy, select: { userId: true, template: true, on: true }, ...page }),
      (r: { userId: string; template: string }) => ({ companyId_userId_template: { companyId, userId: r.userId, template: r.template } }),
      3,
    );
    expect(whole).toHaveLength(11);
    expect(paged).toEqual(whole);
  });
});
