// The structure CSV import finds a member by email. The check (features/api/structure-csv.ts) matches the address
// exactly, ignoring case; the write must too. Prisma's `mode: "insensitive"` is ILIKE on Postgres, where `_` and `%`
// are wildcards: a row for a_b@x.ch would then overwrite axb@x.ch, a person the check never showed.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Plan } from "@/features/api/structure-csv";
import { getDb } from "@/lib/db/client";
import { findCompanyByEmailDomain } from "@/lib/db/companies";
import { applyStructureCsv } from "@/lib/db/structure-csv";
import { sameText } from "@/lib/db/exact-match";

const db = getDb();
let companyId = "";

const plan = (email: string, name: string, op: "add" | "change"): Plan => ({
  units: [], roles: [], routes: [],
  members: [{ op, line: 2, name, email, dept: "Ops", role: "employee", locale: null, seat: null }],
  same: { units: 0, roles: 0, members: 0, routes: 0 }, ignored: {}, rows: {},
});

beforeAll(async () => {
  const c = await db.company.create({ data: { openedAt: new Date(), slug: "sec-structure-email", name: "Sec Structure Email", seedJson: {} } });
  companyId = c.id;
  await db.user.createMany({
    data: [
      { companyId, name: "Axel Bauer", email: "axb@x.ch", dept: "Ops", role: "employee" },
      { companyId, name: "Percy", email: "p100@x.ch", dept: "Ops", role: "employee" },
      { companyId, name: "Mia Muster", email: "Mia@X.ch", dept: "Ops", role: "employee" },
    ],
  });
});

afterAll(async () => {
  await db.company.delete({ where: { id: companyId } });
});

const byEmail = (email: string) => db.user.findFirst({ where: { companyId, email }, select: { name: true } });

describe("structure import: a member by exact email", () => {
  it("adds a_b@x.ch as a new person and leaves axb@x.ch alone", async () => {
    await applyStructureCsv(companyId, plan("a_b@x.ch", "Anna Berg", "add"), "test");
    expect(await byEmail("axb@x.ch")).toEqual({ name: "Axel Bauer" });
    expect(await byEmail("a_b@x.ch")).toEqual({ name: "Anna Berg" });
  });

  it("treats % as a letter, not as any text", async () => {
    await applyStructureCsv(companyId, plan("p%@x.ch", "Pia", "add"), "test");
    expect(await byEmail("p100@x.ch")).toEqual({ name: "Percy" });
    expect(await byEmail("p%@x.ch")).toEqual({ name: "Pia" });
  });

  it("still finds a person whose address differs only in case", async () => {
    await applyStructureCsv(companyId, plan("mia@x.ch", "Mia Neu", "change"), "test");
    expect(await byEmail("Mia@X.ch")).toEqual({ name: "Mia Neu" });
    expect(await db.user.count({ where: { companyId, email: { in: ["mia@x.ch", "Mia@X.ch"] } } })).toBe(1);
  });
});

describe("sign-in lookups by email are exact too", () => {
  // The filter SSO's first sign-in (identity/finish.ts), SCIM, the members editor and case notices use.
  it("sameText finds an address in any case and never through _ or %", async () => {
    const find = async (v: string) => (await db.user.findMany({ where: { companyId, email: sameText(v) }, select: { email: true }, orderBy: { email: "asc" } })).map((u) => u.email);
    expect(await find("AXB@X.CH")).toEqual(["axb@x.ch"]);
    expect(await find("a_b@x.ch")).toEqual(["a_b@x.ch"]); // the import above added it; axb@x.ch is not a match
    expect(await find("p_00@x.ch")).toEqual([]);
    expect(await find("%@x.ch")).toEqual([]);
    expect(await find("mia@x.ch")).toEqual(["Mia@X.ch"]);
  });

  it("the login's company-by-domain step does not read _ as any letter", async () => {
    expect((await findCompanyByEmailDomain("someone@x.ch"))?.id).toBe(companyId);
    expect(await findCompanyByEmailDomain("someone@x_ch")).toBeNull();
  });
});
