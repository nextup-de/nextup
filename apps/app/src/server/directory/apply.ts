// Writing a directory page into users, seats and cases. The plan is features/directory/apply.ts;
// this file only reads and writes rows. Every query names the company at the top level.
// employeeId is never logged: nothing here logs at all.
import type { DirectoryPage } from "@nextup/contracts/public";
import { seatsOfRole, type SeatRow } from "@/features/auth/identity";
import { reduce, type State } from "@/features/cases/reducer";
import { heldOf, planDirectoryDelta, type Held, type PlanRef } from "@/features/directory/apply";
import { SCIM_LINK_ISSUER } from "@/features/identity";
import type { DirectoryCounts, DirectorySourceKind } from "@/features/directory";
import { getDb } from "@/lib/db/client";
import { loadSeed } from "@/lib/db/companies";
import type { Tx } from "@/lib/db/org-edit";
import { appendEventRow, loadLog } from "@/lib/db/events";
import { formerCheck } from "@/lib/db/former";
import { loadSeats } from "@/lib/db/holders";
import { byId, readAll } from "@/lib/db/paged";

const ACTOR = "system:directory";

/** The company's active people, every one of them, a page at a time. */
const activeUserIds = (companyId: string) =>
  readAll((page) => getDb().user.findMany({ where: { companyId, active: true }, select: { id: true }, orderBy: { id: "asc" }, ...page }), byId);

/** Switch users off and vacate their seats. Returns the ids actually switched (active ones only) and the seats vacated. */
async function switchOff(companyId: string, userIds: string[], now: Date, alsoInTx?: (tx: Tx) => Promise<void>): Promise<{ users: string[]; seatIds: Map<string, string[]> }> {
  const db = getDb();
  const users: string[] = [];
  const seatIds = new Map<string, string[]>();
  for (const userId of userIds) {
    const done = await db.$transaction(async (tx) => {
      const r = await tx.user.updateMany({ where: { id: userId, companyId, active: true }, data: { active: false, deactivatedAt: now } });
      if (r.count === 0) return null;
      // bounded: one person's seats
      const seats = await tx.orgRoleHolder.findMany({ where: { companyId, userId }, select: { id: true } });
      await tx.orgRoleHolder.updateMany({ where: { companyId, userId }, data: { userId: null } });
      await alsoInTx?.(tx);
      return seats.map((s) => s.id);
    });
    if (done) { users.push(userId); seatIds.set(userId, done); }
  }
  return { users, seatIds };
}

/**
 * The company's seats and reduced log as a leaver's run reads them, loaded on first use and shared by handCases and
 * vacateProjects: one replay of the log instead of two. The hand-overs handCases writes in between change cases only,
 * never a project (the reducer opens or changes a project only on a yes or a project.* event), and vacateProjects reads
 * only projects. Null when the company or its seed is gone.
 */
type LeaverState = () => Promise<{ seats: SeatRow[]; state: State } | null>;
function leaverState(companyId: string, now: Date): LeaverState {
  let loaded: ReturnType<LeaverState> | null = null;
  return () => (loaded ??= (async () => {
    const company = await getDb().company.findUnique({ where: { id: companyId }, select: { slug: true } });
    if (!company) return null;
    const seed = await loadSeed(company.slug);
    if (!seed) return null;
    const seats = await loadSeats(companyId);
    return { seats, state: reduce({ ...seed, seats }, await loadLog(companyId, now)) };
  })());
}

/** Hand each open case on a vacated seat to the role's first other seat with an active user. */
async function handCases(companyId: string, vacated: string[], now: Date, load: LeaverState): Promise<number> {
  if (vacated.length === 0) return 0;
  const loaded = await load();
  if (!loaded) return 0;
  const { seats, state } = loaded;
  const activeIds = new Set((await activeUserIds(companyId)).map((u) => u.id));
  const gone = new Set(vacated);
  let handed = 0;
  for (const c of state.cases) {
    if (!c.open || !c.assigneeSeatId || !gone.has(c.assigneeSeatId) || !c.assigneeRoleId) continue;
    const to = seatsOfRole(seats, c.assigneeRoleId).find((s) => s.id !== c.assigneeSeatId && s.userId !== null && activeIds.has(s.userId));
    if (!to) continue; // nobody else holds the role: the case stays with the role
    const r = await appendEventRow(
      companyId,
      { id: crypto.randomUUID(), day: 0, type: "case.handed", actor: ACTOR, targetId: c.id, payload: { to: to.label, toRoleHolderId: to.id, why: "leaver" } },
      { source: "directory", idemKey: `dir:leaver:${c.id}:${c.assigneeSeatId}`, now },
    );
    if (r.ok && !r.duplicate) handed++;
  }
  return handed;
}

/**
 * The projects a leaver leaves behind (MOV). Per live project: where they lead, project.lead.vacated (the
 * reducer frees their open steps too); else where they are a member, the sponsor, a follower or own an open step,
 * project.member off with unassign. The key carries the leaver's deactivation (`deactivatedAt`, persisted by switchOff),
 * so the same departure retried writes nothing new, while leaving again after a reactivation and a new appointment
 * is a new departure and writes again. Returns how many events were newly written.
 */
async function vacateProjects(companyId: string, userIds: string[], now: Date, load: LeaverState): Promise<number> {
  if (userIds.length === 0) return 0;
  const db = getDb();
  const loaded = await load();
  if (!loaded) return 0;
  const { state } = loaded;
  // bounded: the leavers given
  const left = await db.user.findMany({ where: { companyId, id: { in: userIds } }, select: { id: true, deactivatedAt: true } });
  const occurrence = new Map(left.map((u) => [u.id, (u.deactivatedAt ?? now).getTime()]));
  let written = 0;
  const write = async (type: "project.lead.vacated" | "project.member", projectId: string, userId: string, key: string, payload: Record<string, unknown>) => {
    const r = await appendEventRow(
      companyId,
      { id: crypto.randomUUID(), day: 0, type, actor: ACTOR, targetId: projectId, payload },
      { source: "directory", idemKey: key, now },
    );
    if (r.ok && !r.duplicate) written++;
  };
  for (const p of state.projects) {
    if (p.status === "stopped" || p.status === "recognised") continue;
    for (const userId of userIds) {
      const at = occurrence.get(userId);
      if (at === undefined) continue;
      if (p.leadUserId === userId) {
        await write("project.lead.vacated", p.id, userId, `dir:vacated:${p.id}:${userId}:${at}`, { userId });
      } else if (
        p.memberUserIds.includes(userId) || p.sponsorUserId === userId || p.followerUserIds.includes(userId)
        || p.steps.some((st) => st.ownerUserId === userId && st.column !== "done")
      ) {
        await write("project.member", p.id, userId, `dir:left:${p.id}:${userId}:${at}`, { userId, on: false, unassign: true });
      }
    }
  }
  return written;
}

/**
 * The seats a leaver leaves empty: for each seat a user actually switched off held, when no other seat of its role has an active user,
 * org.seat.vacant { seatId, roleId, userId } as the directory, so the company admins are told at once (the Org page marks the seat already). The key
 * carries the number of org.seat.vacant already in the log for that seat and user, so leaving again after a reactivation writes again; a retry of the
 * same departure finds nobody switched off and writes nothing. Returns how many were newly written.
 */
async function markVacantSeats(companyId: string, off: { users: string[]; seatIds: Map<string, string[]> }, now: Date): Promise<number> {
  if (off.users.length === 0) return 0;
  const db = getDb();
  const seatIds = off.users.flatMap((u) => off.seatIds.get(u) ?? []);
  if (seatIds.length === 0) return 0;
  // Read once for every seat, not three queries a seat: nothing below changes users, seats or these events' counts
  // for another seat (each seat was held by one leaver).
  const [activeRows, seatRows, earlier] = await Promise.all([
    activeUserIds(companyId),
    // bounded: the seats given
    db.orgRoleHolder.findMany({ where: { companyId, id: { in: seatIds } }, select: { id: true, roleId: true } }),
    // bounded: the vacancies of the seats given
    db.caseEvent.findMany({ where: { companyId, type: "org.seat.vacant", targetId: { in: seatIds } }, select: { targetId: true, payload: true } }),
  ]);
  const active = new Set(activeRows.map((u) => u.id));
  const roleOf = new Map(seatRows.map((s) => [s.id, s.roleId]));
  // bounded: the seats of these seats' roles
  const holders = await db.orgRoleHolder.findMany({ where: { companyId, roleId: { in: [...new Set(roleOf.values())] } }, select: { id: true, roleId: true, userId: true } });
  const earlierFor = (seatId: string, userId: string) =>
    earlier.filter((e) => e.targetId === seatId && (e.payload as { userId?: unknown } | null)?.userId === userId).length;
  let written = 0;
  for (const userId of off.users) {
    for (const seatId of off.seatIds.get(userId) ?? []) {
      const roleId = roleOf.get(seatId);
      if (roleId === undefined) continue;
      if (holders.some((o) => o.roleId === roleId && o.id !== seatId && o.userId !== null && active.has(o.userId))) continue;
      const n = earlierFor(seatId, userId);
      const r = await appendEventRow(
        companyId,
        { id: crypto.randomUUID(), day: 0, type: "org.seat.vacant", actor: ACTOR, targetId: seatId, payload: { seatId, roleId, userId } },
        { source: "directory", idemKey: `dir:seat-vacant:${seatId}:${userId}:${n}`, now },
      );
      if (r.ok && !r.duplicate) written++;
    }
  }
  return written;
}

/** One user leaves: inactive, seats vacated, open cases on them handed. Zero counts when they were inactive already. */
export async function deactivateUser(companyId: string, userId: string, now: Date = new Date(), alsoInTx?: (tx: Tx) => Promise<void>): Promise<Pick<DirectoryCounts, "deactivated" | "handed">> {
  const off = await switchOff(companyId, [userId], now, alsoInTx);
  const load = leaverState(companyId, now);
  const handed = await handCases(companyId, [...off.seatIds.values()].flat(), now, load);
  await vacateProjects(companyId, off.users, now, load);
  await markVacantSeats(companyId, off, now);
  return { deactivated: off.users.length, handed };
}

/** Apply one page of any directory source to the company. The same page twice changes nothing. */
export async function applyDirectoryDelta(
  companyId: string,
  source: DirectorySourceKind,
  page: DirectoryPage,
  now: Date = new Date(),
): Promise<DirectoryCounts & { held: Held }> {
  const db = getDb();
  // SCIM keys people by the subject of their SCIM link; the other sources do not read the links.
  const [users, units, withHandle, scimLinks, pseudonyms, isFormer] = await Promise.all([
    readAll((page) => db.user.findMany({
      where: { companyId },
      select: { id: true, entraOid: true, employeeId: true, email: true, active: true, managerId: true, dept: true, name: true, line: true, isStackAdmin: true },
      orderBy: { id: "asc" },
      ...page,
    }), byId),
    // small table: one company's units
    db.orgUnit.findMany({ where: { companyId }, select: { key: true, name: true, sort: true } }),
    readAll((page) => db.user.findMany({ where: { companyId, handle: { not: null } }, select: { id: true, handle: true }, orderBy: { id: "asc" }, ...page }), byId),
    source === "scim"
      ? readAll((page) => db.externalIdentity.findMany({ where: { companyId, provider: "scim", issuer: SCIM_LINK_ISSUER }, select: { id: true, userId: true, subject: true }, orderBy: { id: "asc" }, ...page }), byId)
      : Promise.resolve([]),
    readAll(
      (page) => db.pseudonym.findMany({ where: { companyId }, select: { userId: true }, orderBy: { userId: "asc" }, ...page }),
      (p: { userId: string }) => ({ companyId_userId: { companyId, userId: p.userId } }),
    ),
    formerCheck(companyId),
  ]);
  const subjectOf = new Map(scimLinks.map((l) => [l.userId, l.subject]));
  const gone = new Set(pseudonyms.map((p) => p.userId));
  const marked = users.map((u) => ({ ...u, pseudonymised: gone.has(u.id) }));
  // Someone pseudonymised is not on the page at all, and is nobody's manager any more: a manager the
  // company cannot place would hold the colleague back every round.
  const entries = page.entries
    .filter((e) => !isFormer(e.externalId) && !isFormer(e.email))
    .map((e) => (isFormer(e.managerExternalId) ? { ...e, managerExternalId: null } : e));
  const plan = planDirectoryDelta({
    source, units,
    page: { ...page, entries },
    users: source === "scim" ? marked.map((u) => ({ ...u, scimSubject: subjectOf.get(u.id) ?? null })) : marked,
    takenHandles: withHandle.flatMap((h) => (h.handle ? [h.handle] : [])),
  });

  await db.$transaction(async (tx) => {
    // One insert for every new person; the email is unique in the company, so it finds each plan entry's row.
    const rows = plan.creates.length === 0 ? [] : await tx.user.createManyAndReturn({
      data: plan.creates.map((c) => ({
        companyId, name: c.name, email: c.email, role: c.role, dept: c.dept, line: c.line, ini: c.ini, handle: c.handle,
        entraOid: c.entraOid, employeeId: c.employeeId, directorySyncedAt: now,
      })),
      select: { id: true, email: true },
    });
    const idByEmail = new Map(rows.map((r) => [r.email, r.id]));
    const created = plan.creates.map((c) => {
      const id = idByEmail.get(c.email);
      if (id === undefined) throw new Error("directory: a created user is missing");
      return id;
    });
    const links = [
      ...(source === "scim" ? plan.creates.map((c, i) => ({ userId: created[i], subject: c.externalId })) : []),
      ...plan.links,
    ];
    if (links.length > 0) {
      await tx.externalIdentity.createMany({ data: links.map((l) => ({ companyId, userId: l.userId, provider: "scim", issuer: SCIM_LINK_ISSUER, subject: l.subject })) });
    }
    for (const u of plan.updates) {
      const { active, ...rest } = u.fields;
      // sequential: each person gets their own changed fields
      await tx.user.updateMany({
        where: { id: u.userId, companyId },
        data: { ...rest, ...(active ? { active: true, deactivatedAt: null } : {}) },
      });
    }
    if (plan.seen.length > 0) await tx.user.updateMany({ where: { companyId, id: { in: plan.seen } }, data: { directorySyncedAt: now } });
    const idOf = (r: PlanRef) => ("userId" in r ? r.userId : created[r.create]);
    // One update per manager for everyone who reports to them; a person named twice keeps the last, as before.
    const managerOf = new Map(plan.managers.map((m) => [idOf(m.who), m.manager ? idOf(m.manager) : null]));
    const byManager = new Map<string | null, string[]>();
    for (const [who, manager] of managerOf) byManager.set(manager, [...(byManager.get(manager) ?? []), who]);
    for (const [managerId, ids] of byManager) {
      // sequential: one update per manager, each with its own value
      await tx.user.updateMany({ where: { id: { in: ids }, companyId }, data: { managerId } });
    }
  });

  const off = await switchOff(companyId, plan.leavers, now);
  const load = leaverState(companyId, now);
  const handed = await handCases(companyId, [...off.seatIds.values()].flat(), now, load);
  await vacateProjects(companyId, off.users, now, load);
  await markVacantSeats(companyId, off, now);
  // An update that only came back from leaving is an update, a leaver is not.
  return { added: plan.creates.length, updated: plan.updates.length, deactivated: off.users.length, handed, held: heldOf(plan) };
}
