// The platform Connections page lists the newest raises of every company and who owns each. The people are read
// only for the companies those raises are in: the owner's address must still come from the seat's person, of the
// raise's own company, and a company with no raise shown must not matter.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EMPTY_SEED } from "@/features/company/empty";
import { toSeedJson } from "@/features/company/parse";
import { getDb } from "@/lib/db/client";
import { noticeTasks } from "@/server/connections";

const db = getDb();
const SLUGS = ["notice-a", "notice-b", "notice-quiet"];

async function companyWithSeat(slug: string, owner: string) {
  const c = await db.company.create({ data: { slug, name: slug, stage: "pilot", seedJson: toSeedJson(EMPTY_SEED) as object } });
  const user = await db.user.create({ data: { companyId: c.id, name: owner, email: `${owner.toLowerCase()}@${slug}.test`, role: "lead" } });
  const unit = await db.orgUnit.create({ data: { companyId: c.id, key: "OPS", name: "Operations" } });
  const role = await db.orgRole.create({ data: { companyId: c.id, orgUnitId: unit.id, title: "Lead" } });
  const seat = await db.orgRoleHolder.create({ data: { companyId: c.id, roleId: role.id, name: owner, userId: user.id } });
  return { id: c.id, seatId: seat.id };
}

const raise = (companyId: string, id: string, seatId: string) =>
  db.caseEvent.create({
    data: { id, companyId, day: 1, type: "case.raised", actor: "Someone", targetId: `${id}-case`, payload: { title: `Raise ${id}`, assigneeRoleHolderId: seatId } },
  });

beforeAll(async () => {
  await db.company.deleteMany({ where: { slug: { in: SLUGS } } });
  const a = await companyWithSeat("notice-a", "Ann");
  const b = await companyWithSeat("notice-b", "Bea");
  await companyWithSeat("notice-quiet", "Quinn");
  await raise(a.id, "na1", a.seatId);
  await raise(b.id, "nb1", b.seatId);
  await raise(a.id, "na2", a.seatId);
});

afterAll(async () => {
  await db.company.deleteMany({ where: { slug: { in: SLUGS } } });
});

describe("noticeTasks", () => {
  it("names each raise's owner from its own company's people, newest first", async () => {
    const tasks = (await noticeTasks(25)).filter((t) => SLUGS.includes(t.slug));
    expect(tasks.map((t) => [t.slug, t.title, t.ownerName, t.ownerEmail])).toEqual([
      ["notice-a", "Raise na2", "Ann", "ann@notice-a.test"],
      ["notice-b", "Raise nb1", "Bea", "bea@notice-b.test"],
      ["notice-a", "Raise na1", "Ann", "ann@notice-a.test"],
    ]);
  });
});
