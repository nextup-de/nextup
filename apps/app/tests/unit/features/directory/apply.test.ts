import { describe, expect, it } from "vitest";
import type { DirectoryEntry, DirectoryPage } from "@nextup/contracts/public";
import { planDirectoryDelta, type PlanUser } from "@/features/directory/apply";

const units = [
  { key: "ENG", name: "Engineering", sort: 0 },
  { key: "QUA", name: "Quality", sort: 1 },
];
const entry = (o: Partial<DirectoryEntry> & { externalId: string }): DirectoryEntry => ({
  displayName: "Pat Example", email: o.externalId + "@x.example", department: "Engineering", jobTitle: null,
  managerExternalId: null, groupExternalIds: [], active: true, ...o,
});
const page = (entries: DirectoryEntry[], removed: string[] = []): DirectoryPage => ({ entries, groups: [], removedExternalIds: removed, nextCursor: null });
const user = (o: Partial<PlanUser> & { id: string }): PlanUser => ({
  entraOid: null, employeeId: null, email: (o.entraOid ?? o.employeeId ?? o.id) + "@x.example", active: true, managerId: null, dept: "ENG", ...o,
});
const run = (p: DirectoryPage, users: PlanUser[] = [], source: "graph" | "successfactors" = "graph", takenHandles: string[] = []) =>
  planDirectoryDelta({ source, page: p, users, units, takenHandles });

describe("DIR plan a directory page", () => {
  it("creates a new entry as a member in its unit with a free handle", () => {
    const plan = run(page([entry({ externalId: "o1", displayName: "Ann Neu" })]), [], "graph", ["Anonymous #0001"]);
    expect(plan.creates).toHaveLength(1);
    expect(plan.creates[0]).toMatchObject({ dept: "ENG", role: "member", entraOid: "o1", employeeId: null, email: "o1@x.example" });
    expect(plan.creates[0].handle).toMatch(/^Anonymous #\d{4}$/);
    expect(plan.creates[0].handle).not.toBe("Anonymous #0001");
  });

  it("skips an entry whose department matches no unit", () => {
    const plan = run(page([entry({ externalId: "o1", department: "Marketing" })]));
    expect(plan.creates).toEqual([]);
    expect(plan.skipped).toEqual([{ externalId: "o1", reason: "no-unit" }]);
  });

  it("updates dept of a user matched by object id", () => {
    const plan = run(page([entry({ externalId: "o1", department: "quality" })]), [user({ id: "u1", entraOid: "o1" })]);
    expect(plan.creates).toEqual([]);
    expect(plan.updates).toEqual([{ userId: "u1", fields: { dept: "QUA" } }]);
  });

  it("matches a user without entraOid by email and binds the id", () => {
    const plan = run(page([entry({ externalId: "o1", email: "U1@X.example" })]), [user({ id: "u1", email: "u1@x.example" })]);
    expect(plan.creates).toEqual([]);
    expect(plan.updates).toEqual([{ userId: "u1", fields: { entraOid: "o1" } }]);
  });

  it("leaves the email of an IT console admin alone and applies the rest", () => {
    const moved = page([entry({ externalId: "o1", email: "new@x.example", department: "Quality" })]);
    const at = { id: "u1", entraOid: "o1", email: "old@x.example" };
    expect(run(moved, [user({ ...at, isStackAdmin: true })]).updates).toEqual([{ userId: "u1", fields: { dept: "QUA" } }]);
    expect(run(moved, [user(at)]).updates).toEqual([{ userId: "u1", fields: { email: "new@x.example", dept: "QUA" } }]);
  });

  it("keeps two users of the same display name apart when their object ids differ", () => {
    const plan = run(
      page([entry({ externalId: "o1", displayName: "Sam Same" }), entry({ externalId: "o2", displayName: "Sam Same" })]),
      [user({ id: "u1", entraOid: "o1", name: "Sam Same" })],
    );
    expect(plan.updates).toEqual([]);
    expect(plan.creates.map((c) => c.entraOid)).toEqual(["o2"]);
  });

  it("resolves the manager of an entry created in the same page", () => {
    const plan = run(page([
      entry({ externalId: "o1", managerExternalId: "o2" }),
      entry({ externalId: "o2" }),
    ]), [user({ id: "u9", entraOid: "o9" })]);
    expect(plan.creates.map((c) => c.externalId)).toEqual(["o1", "o2"]);
    expect(plan.managers).toEqual([{ who: { create: 0 }, manager: { create: 1 } }]);
  });

  it("leaves the stored manager alone when the entry says it is unchanged", () => {
    const users = [user({ id: "u1", entraOid: "o1", managerId: "u2" }), user({ id: "u2", entraOid: "o2" })];
    const plan = run(page([entry({ externalId: "o1", managerExternalId: null, managerUnchanged: true })]), users);
    expect(plan.managers).toEqual([]);
    expect(plan.unknownManagers).toBe(0);
  });

  it("still clears the manager when the entry says there is none", () => {
    const users = [user({ id: "u1", entraOid: "o1", managerId: "u2" }), user({ id: "u2", entraOid: "o2" })];
    expect(run(page([entry({ externalId: "o1", managerExternalId: null })]), users).managers).toEqual([{ who: { userId: "u1" }, manager: null }]);
  });

  it("keeps the stored manager and counts it when the named manager is not known yet", () => {
    const users = [user({ id: "u1", entraOid: "o1", managerId: "u2" }), user({ id: "u2", entraOid: "o2" })];
    const plan = run(page([entry({ externalId: "o1", managerExternalId: "o-later" })]), users);
    expect(plan.managers).toEqual([]);
    expect(plan.unknownManagers).toBe(1);
  });

  it("marks active false and removed ids as leavers", () => {
    const users = [user({ id: "u1", entraOid: "o1" }), user({ id: "u2", entraOid: "o2" }), user({ id: "u3", entraOid: "o3", active: false })];
    const plan = run(page([entry({ externalId: "o1", active: false })], ["o2", "o3"]), users);
    // An id named only in removedExternalIds (Graph sends no entry for a deleted user) leaves too; an inactive one stays as is.
    expect(plan.leavers.sort()).toEqual(["u1", "u2"]);
    const plan2 = run(page([], ["o2", "o3"]), users);
    expect(plan2.leavers).toEqual(["u2"]);
    expect(plan2.updates).toEqual([]);
  });

  it("takes the employeeId of a Graph entry on create and update, never one another user holds", () => {
    const created = run(page([entry({ externalId: "o1", employeeId: "P1" })]));
    expect(created.creates[0]).toMatchObject({ entraOid: "o1", employeeId: "P1" });
    const updated = run(page([entry({ externalId: "o1", employeeId: "P1" })]), [user({ id: "u1", entraOid: "o1" })]);
    expect(updated.updates).toEqual([{ userId: "u1", fields: { employeeId: "P1" } }]);
    const taken = run(page([entry({ externalId: "o1", employeeId: "P1" })]), [user({ id: "u1", entraOid: "o1" }), user({ id: "u2", entraOid: "o2", employeeId: "P1" })]);
    expect(taken.updates).toEqual([]);
  });

  it("matches successfactors entries by employeeId", () => {
    const plan = run(page([entry({ externalId: "E7", department: "Quality" })]), [user({ id: "u1", employeeId: "E7" })], "successfactors");
    expect(plan.updates).toEqual([{ userId: "u1", fields: { dept: "QUA" } }]);
    const created = run(page([entry({ externalId: "E8" })]), [], "successfactors");
    expect(created.creates[0]).toMatchObject({ employeeId: "E8", entraOid: null });
  });
});
