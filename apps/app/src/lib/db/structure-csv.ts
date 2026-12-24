// Reads the current structure for the CSV check and applies a checked plan. Every write goes through
// the org-edit writers, so import and editor never disagree; a member is found by email. All of it runs in
// one transaction: a failure anywhere leaves nothing behind. Never deletes.
import type { Current, FileKind, MemberPlan, Plan, RoleRef } from "@/features/api/structure-csv";
import { getDb } from "./client";
import { loadKnowledge } from "./knowledge";
import * as write from "./org-edit";
import type { Tx } from "./org-edit";
import { sameText } from "./exact-match";
import { byId, readAll } from "./paged";

export async function loadCurrent(companyId: string): Promise<Current> {
  const [k, members] = await Promise.all([
    loadKnowledge(companyId),
    readAll((page) => getDb().user.findMany({
      where: { companyId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, name: true, email: true, dept: true, role: true, locale: true, active: true, isStackAdmin: true }, ...page,
    }), byId),
  ]);
  return { ...k, members };
}

export type Applied = Record<FileKind, { added: number; changed: number }>;

const refId = (r: RoleRef) => `${r.unitKey}\u0000${r.title}`;
const gone = (what: string) => new Error(`import: ${what} is gone; the structure changed since the check`);

type Holder = { id: string; name: string; userId: string | null };
/** One import under way: where it writes, and the ids of what exists so far, which grow as the plan is applied. */
type Import = {
  companyId: string; by: string; tx: Tx;
  /** Unit id by key. */
  units: Map<string, string>;
  /** Role id by refId. */
  roles: Map<string, string>;
  /** The seats of each role id. */
  holders: Map<string, Holder[]>;
  out: Applied;
};

const none = () => ({ added: 0, changed: 0 });
const count = (im: Import, kind: FileKind, op: "add" | "change") => { im.out[kind][op === "add" ? "added" : "changed"]++; };

/**
 * Write `plan` for the company. With `outer` it joins that transaction (so the caller can add its audit
 * row); without, it opens one of its own. `by` is the admin's display name for the `updatedBy` columns.
 */
export async function applyStructureCsv(companyId: string, plan: Plan, by: string, outer?: Tx): Promise<Applied> {
  const run = async (tx: Tx): Promise<Applied> => {
    const im: Import = {
      companyId, by, tx, units: new Map(), roles: new Map(), holders: new Map(), out: { units: none(), roles: none(), members: none(), routes: none() },
    };
    await applyUnits(im, plan.units);
    await readRoles(im);
    await applyRoles(im, plan.roles);
    await applyMembers(im, plan.members);
    await applyRoutes(im, plan.routes);
    return im.out;
  };
  return outer ? run(outer) : getDb().$transaction(run, { timeout: 300_000, maxWait: 10_000 });
}

async function applyUnits(im: Import, plan: Plan["units"]): Promise<void> {
  const { companyId, by, tx } = im;
  // small table: one company's units
  const existing = await tx.orgUnit.findMany({ where: { companyId }, select: { id: true, key: true } });
  for (const u of existing) im.units.set(u.key, u.id);
  for (const u of plan) {
    const parentId = u.parentKey === null ? null : (im.units.get(u.parentKey) ?? null);
    if (u.parentKey !== null && parentId === null) throw gone(`unit ${u.parentKey}`);
    const fields = { name: u.name, kind: u.kind, headcount: u.headcount, parentId };
    if (u.op === "add") im.units.set(u.key, await write.addUnit(companyId, by, { key: u.key, ...fields }, tx));
    else {
      const id = im.units.get(u.key);
      if (!id) throw gone(`unit ${u.key}`);
      await write.updateUnit(companyId, by, id, fields, tx);
    }
    count(im, "units", u.op);
  }
}

/** The roles and the seats as they stand once the units are written; of two roles with one title in a unit the first counts. */
async function readRoles({ companyId, tx, units, roles, holders }: Import): Promise<void> {
  const unitKeyOf = new Map([...units].map(([k, id]) => [id, k]));
  // small table: one company's roles
  const existing = await tx.orgRole.findMany({ where: { companyId }, orderBy: { sort: "asc" }, select: { id: true, title: true, orgUnitId: true } });
  for (const r of existing) {
    const ref = refId({ unitKey: unitKeyOf.get(r.orgUnitId) ?? "", title: r.title });
    if (!roles.has(ref)) roles.set(ref, r.id);
  }
  const seats = await readAll((page) => tx.orgRoleHolder.findMany({
    where: { companyId }, orderBy: [{ sort: "asc" }, { id: "asc" }], select: { id: true, roleId: true, name: true, userId: true }, ...page,
  }), byId);
  for (const h of seats) holders.set(h.roleId, [...(holders.get(h.roleId) ?? []), h]);
}

function needRole(im: Import, r: RoleRef): string {
  const id = im.roles.get(refId(r));
  if (!id) throw gone(`role ${r.title}`);
  return id;
}

/** A new seat at the role, its name numbered when the role has one of that name, taken by `userId` when there is one. */
async function addHolder({ companyId, tx, holders }: Import, roleId: string, name: string, userId: string | null): Promise<void> {
  const have = holders.get(roleId) ?? [];
  let n = name;
  for (let i = 2; have.some((h) => h.name === n); i++) n = `${name} ${i}`;
  const id = await write.addSeat(companyId, roleId, n, null, tx);
  const h: Holder = { id, name: n, userId: null };
  holders.set(roleId, [...have, h]);
  if (userId !== null && !(await write.linkSeat(companyId, id, userId, tx))) throw gone("a member");
  h.userId = userId;
}

async function applyRoles(im: Import, plan: Plan["roles"]): Promise<void> {
  const { companyId, by, tx } = im;
  for (const r of plan) {
    const fields = {
      orgUnitId: im.units.get(r.unitKey) ?? "", title: r.title, decides: r.decides, spendLimitEur: r.spendLimitEur,
      reportsToId: r.reportsTo ? needRole(im, r.reportsTo) : null,
    };
    if (!fields.orgUnitId) throw gone(`unit ${r.unitKey}`);
    if (r.op === "add") im.roles.set(refId(r), await write.addRole(companyId, by, fields, tx));
    else await write.updateRole(companyId, by, needRole(im, r), fields, tx);
    const roleId = needRole(im, r);
    if (r.seats !== null) for (let i = (im.holders.get(roleId) ?? []).length; i < r.seats; i++) await addHolder(im, roleId, r.title, null);
    count(im, "roles", r.op);
  }
}

const emailKey = (email: string) => email.toLowerCase();

async function applyMembers(im: Import, plan: readonly MemberPlan[]): Promise<void> {
  const { companyId, tx } = im;
  const { known, adminRole } = await findMembers(im, plan);
  const created = await createMembers(im, plan, known);
  for (const m of plan) {
    const userId = known.get(emailKey(m.email));
    if (userId === undefined) throw gone("a member");
    if (!created.has(m)) {
      if (adminRole.has(userId) && adminRole.get(userId) !== m.role) throw gone("a member's role");
      // sequential: each member gets their own fields
      await tx.user.updateMany({ where: { id: userId, companyId }, data: { name: m.name, dept: m.dept, role: m.role, locale: m.locale } });
    }
    if (m.seat) await seatMember(im, needRole(im, m.seat), m.name, userId);
    count(im, "members", m.op);
  }
}

/**
 * Every member the plan names, found by email (case aside) in one read: `known` is their id by emailKey, the oldest where two match.
 * The check refuses a console admin's role; `adminRole` catches one who became a console admin since.
 */
async function findMembers({ companyId, tx }: Import, plan: readonly MemberPlan[]) {
  // bounded: the members the plan names
  const matches = plan.length === 0 ? [] : await tx.user.findMany({
    where: { companyId, OR: plan.map((m) => ({ email: sameText(m.email) })) },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, email: true, role: true, isStackAdmin: true },
  });
  const known = new Map<string, string>();
  for (const u of matches) if (!known.has(emailKey(u.email))) known.set(emailKey(u.email), u.id);
  const adminRole = new Map(matches.flatMap((u) => (u.isStackAdmin ? [[u.id, u.role] as const] : [])));
  return { known, adminRole };
}

/**
 * The new ones in one insert, their ids added to `known`; the rows they were made from come back. No login code: the member gets one the usual
 * way (invite or console). A repeated email is created once, from its first row; its later rows then update it, as one by one did.
 */
async function createMembers({ companyId, tx }: Import, plan: readonly MemberPlan[], known: Map<string, string>): Promise<Set<MemberPlan>> {
  const fresh: MemberPlan[] = [];
  const firstOf = new Set<string>();
  for (const m of plan) {
    if (known.has(emailKey(m.email)) || firstOf.has(emailKey(m.email))) continue;
    firstOf.add(emailKey(m.email));
    fresh.push(m);
  }
  if (fresh.length > 0) {
    const made = await tx.user.createManyAndReturn({
      data: fresh.map((m) => ({ companyId, name: m.name, email: m.email, dept: m.dept, role: m.role, locale: m.locale })),
      select: { id: true, email: true },
    });
    for (const u of made) known.set(emailKey(u.email), u.id);
  }
  return new Set(fresh);
}

/** The member sits at the role: as before, else on its first empty seat, else on a new one. */
async function seatMember(im: Import, roleId: string, name: string, userId: string): Promise<void> {
  const have = im.holders.get(roleId) ?? [];
  if (have.some((h) => h.userId === userId)) return;
  const free = have.find((h) => h.userId === null);
  if (!free) return addHolder(im, roleId, name, userId);
  if (!(await write.linkSeat(im.companyId, free.id, userId, im.tx))) throw gone("a member");
  free.userId = userId;
}

async function applyRoutes(im: Import, plan: Plan["routes"]): Promise<void> {
  const { companyId, by, tx } = im;
  // small table: one company's routes
  const rows = await tx.routingRule.findMany({ where: { companyId }, select: { key: true, type: true, deputyRoleId: true, buddyRoleId: true, wait: true } });
  const existing = new Map(rows.map((x) => [x.key, x]));
  for (const r of plan) {
    const old = existing.get(r.key);
    await write.saveRoute(companyId, by, {
      key: r.key, type: old?.type ?? r.key, keywords: r.keywords, ownerRoleId: needRole(im, r.owner),
      deputyRoleId: old?.deputyRoleId ?? null, buddyRoleId: old?.buddyRoleId ?? null, wait: old?.wait ?? "",
    }, tx);
    count(im, "routes", r.op);
  }
}
