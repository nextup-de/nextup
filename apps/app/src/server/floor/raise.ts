// A raise from a shop-floor area: the case lands on a seat of the area's role, signed in
// as the floor user or as system:floor, and the reporter gets a reference. Not a "use server" module:
// the floor actions call it (server/actions/floor.ts).
import { randomBytes, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { usableAuthSecret } from "@/features/admin/environment";
import { FLOOR_ANON_COOKIE, FLOOR_DEVICE_COOKIE, FLOOR_USER_COOKIE, verifyFloorCookie } from "@/features/floor/cookies";
import { hashDeviceToken, readSignedValue } from "@/features/floor/codes";
import { companyPrefix, servedOverHttps } from "@/features/tenant/urls";
import { actorLabel } from "@/features/auth/identity";
import { reviewApplies, reviewSeatFor } from "@/features/approvals/rules";
import { EMPTY_APPROVAL_CONFIG } from "@/features/approvals/types";
import { workdayOf } from "@/features/clock/calendar";
import type { Seed } from "@/features/company/types";
import { deptIsBigEnough, stampEvent, underHandle } from "@/features/cases/stamp";
import { loadUnitPeople } from "@/lib/db/pseudonymise";
import type { Role } from "@/config/roles";
import { checkRaise, floorRaisePayload, newReference, pickSeat, type RaiseInput } from "@/features/floor/raise";
import { seatAbove } from "@/features/knowledge";
import { getDb } from "@/lib/db/client";
import { companyBySlug, companySeed } from "@/lib/db/companies";
import { loadKnowledge } from "@/lib/db/knowledge";
import { appendEventRow } from "@/lib/db/events";
import { deviceByToken, findArea, hashFloor, saveReference, touchDevice } from "@/lib/db/floor";
import { hasDatabase } from "@/lib/db/mode";
import { clientKey, throttle } from "@/server/throttle";

export type FloorDevice = { key: string; deviceId: string | null };
export type FloorRaiseInput = RaiseInput & { area: string; nonce: string };
export type FloorRaiseResult =
  | { ok: true; reference: string | null; duplicate: boolean; roleTitle: string }
  | { ok: false; reason: "vacant" | "paused" | "unknown" | "anonymousOff" | "limited" | "invalid"; message?: string };

const REFERENCE_TRIES = 8;

/** The route a floor area's raises belong to: the first route, in the seed's order, whose owner seat is a seat of the area's role; none when no route is owned by it. */
function areaRouteId(seed: Pick<Seed, "routes" | "seats">, areaRoleId: string): string | null {
  const seats = seed.seats ?? [];
  return seed.routes.find((r) => r.ownerSeatId != null && seats.some((s) => s.id === r.ownerSeatId && s.roleId === areaRoleId))?.id ?? null;
}

/** The deputy role of the route the area's role owns: the first route, in the seed's order, that names it as owner by role or by seat; null when none does or it has no deputy role. */
function deputyRoleOf(seed: Pick<Seed, "routes" | "seats">, areaRoleId: string): string | null {
  const seats = seed.seats ?? [];
  const owns = seed.routes.find((r) => r.ownerRoleId === areaRoleId || (r.ownerSeatId != null && seats.some((s) => s.id === r.ownerSeatId && s.roleId === areaRoleId)));
  const deputy = owns?.deputyRoleId ?? null;
  return deputy === areaRoleId ? null : deputy;
}

type Seat = { id: string; label: string };
type Db = ReturnType<typeof getDb>;

/** Who the raise is from: the signed-in floor user, or system:floor for an anonymous one; null for a user who is gone. */
async function floorActor(db: Db, companyId: string, who: { userId: string } | "anonymous"): Promise<{ actor: string; actorUserId: string | null } | null> {
  if (who === "anonymous") return { actor: "system:floor", actorUserId: null };
  const user = await db.user.findFirst({
    where: { id: who.userId, companyId, active: true },
    select: { id: true, name: true, handle: true, role: true },
  });
  if (!user) return null;
  return { actor: actorLabel({ role: user.role as Role, name: user.name, handle: user.handle }), actorUserId: user.id };
}

/**
 * The seat a raise lands on without review: a seat of the area's role with an active person; in a role nobody sits in, the
 * first seat with a user of the deputy role of the route it owns, else the seat above it. Null when there is none of these.
 */
async function landingSeat(db: Db, companyId: string, seed: Seed, areaRoleId: string): Promise<Seat | null> {
  // bounded: the seats of one role
  const holders = await db.orgRoleHolder.findMany({
    where: { companyId, roleId: areaRoleId },
    orderBy: { sort: "asc" },
    select: { id: true, name: true, userId: true, sort: true },
  });
  const userIds = holders.flatMap((h) => (h.userId === null ? [] : [h.userId]));
  const active = userIds.length
    // bounded: the people in those seats
    ? await db.user.findMany({ where: { companyId, id: { in: userIds }, active: true }, select: { id: true } })
    : [];
  const seat = pickSeat(
    holders.map((h) => ({ id: h.id, label: h.name, userId: h.userId, sort: h.sort })),
    active.map((u) => u.id),
  );
  // A role nobody sits in: the first seat with a user of the deputy role of the route it owns takes the raise, else the seat above
  // it. Only with neither is it refused.
  const deputyRole = seat ? null : deputyRoleOf(seed, areaRoleId);
  // bounded: the seats of one role
  const deputyHolders = deputyRole === null ? [] : await db.orgRoleHolder.findMany({
    where: { companyId, roleId: deputyRole },
    orderBy: { sort: "asc" },
    select: { id: true, name: true, userId: true, sort: true },
  });
  const deputyUsers = deputyHolders.flatMap((h) => (h.userId === null ? [] : [h.userId]));
  // bounded: the people in those seats
  const deputyActive = deputyUsers.length ? await db.user.findMany({ where: { companyId, id: { in: deputyUsers }, active: true }, select: { id: true } }) : [];
  const deputyIds = new Set(deputyActive.map((u) => u.id));
  const deputyFound = deputyHolders.find((h) => h.userId !== null && deputyIds.has(h.userId)); // a deputy seat counts only with an active user
  const deputy = deputyFound ? { id: deputyFound.id, label: deputyFound.name } : null;
  const above = seat || deputy ? null : seatAbove(await loadKnowledge(companyId), areaRoleId);
  return seat ?? deputy ?? (above ? { id: above.id, label: above.name } : null);
}

/** A fresh reference for the case, saved by its hash; null when every try collided. */
async function newSavedReference(companyId: string, caseId: string, areaId: string): Promise<string | null> {
  for (let i = 0; i < REFERENCE_TRIES; i++) {
    const candidate = newReference();
    if (await saveReference(companyId, { hash: hashFloor(companyId, candidate), caseId, areaId })) return candidate;
  }
  return null;
}

export async function raiseFromFloor(
  slug: string,
  input: FloorRaiseInput,
  who: { userId: string } | "anonymous",
  device: FloorDevice,
): Promise<FloorRaiseResult> {
  if (!hasDatabase()) return { ok: false, reason: "unknown" };
  const checked = checkRaise(input);
  if (!checked.ok || !/^[A-Za-z0-9_-]{8,64}$/.test(input.nonce)) return { ok: false, reason: "invalid" };

  const db = getDb();
  const company = await companyBySlug(slug, { id: true, openedAt: true, seedJson: true, stage: true, demoDay: true });
  if (!company) return { ok: false, reason: "unknown" };
  if (!company.openedAt) return { ok: false, reason: "paused" }; // closed until opened: no cases from the floor yet
  const companyId = company.id;

  const area = await findArea(companyId, input.area);
  if (!area) return { ok: false, reason: "unknown" };
  if (!area.on) return { ok: false, reason: "paused" };
  if (who === "anonymous" && !area.anonymous) return { ok: false, reason: "anonymousOff" };

  const from = await floorActor(db, companyId, who);
  if (!from) return { ok: false, reason: "unknown" };
  const { actor, actorUserId } = from;

  // Review comes first (the same review as the web, whatever the channel). When review applies to the area's route and a review seat is
  // free of the raiser, the raise is placed on that seat: the area's own role is not asked, so a vacant area is no obstacle.
  const seed = await companySeed({ id: companyId, seedJson: company.seedJson, stage: company.stage });
  const config = seed.approvals ?? EMPTY_APPROVAL_CONFIG;
  const routeId = areaRouteId(seed, area.roleId);
  const today = seed.clock.mode === "workdays" ? workdayOf(new Date(), seed.clock.calendar) : company.demoDay;
  const reviewSeat = reviewApplies(config, routeId)
    ? reviewSeatFor({
        config, seats: seed.seats ?? [], raiserUserId: actorUserId,
        roles: (seed.roles ?? []).map((r) => ({ id: r.id, title: r.title ?? "", reportsToId: r.reportsToId, spendLimitEur: r.spendLimitEur ?? null })),
      })
    : null;

  const landed = reviewSeat === null ? await landingSeat(db, companyId, seed, area.roleId) : null;
  if (reviewSeat === null && !landed) return { ok: false, reason: "vacant" };

  const limited =
    (await throttle("floorRaise", `${device.key}|${area.id}`)) ??
    (await floorAddressLimit("floorRaiseAddress", device.key, area.id)) ??
    (await throttle("floorRaiseAll", area.id));
  if (limited) return { ok: false, reason: "limited", message: limited };

  // The department a floor raise names is the area's unit. Next to an unnamed raiser (nobody, or a handle) it
  // is stored only when that unit is big enough to hide in (features/cases/stamp.ts).
  const named = who !== "anonymous" && !underHandle(actor);
  const unitName = named || deptIsBigEnough((await loadUnitPeople(companyId)).ofUnit(area.unitId)) ? area.unit.name : "";

  const caseId = `c_${randomUUID()}`;
  const result = await appendEventRow(
    companyId,
    {
      id: `e_${randomUUID()}`,
      day: 0,
      type: "case.raised",
      actor,
      targetId: caseId,
      payload: reviewSeat === null
        ? floorRaisePayload({ ...checked.value, seat: landed as Seat, unitName, anonymous: who === "anonymous" })
        : stampEvent("case.raised", { ...floorRaisePayload({ ...checked.value, seat: reviewSeat, unitName, anonymous: who === "anonymous" }), routeId }, seed, { raiserUserId: actorUserId, today }),
    },
    { actorUserId, source: "floor", idemKey: `floor:${input.nonce}` },
  );
  if (!result.ok) return { ok: false, reason: "unknown" };
  if (result.duplicate) return { ok: true, reference: null, duplicate: true, roleTitle: area.role.title };

  const reference = await newSavedReference(companyId, caseId, area.id);
  if (reference === null) return { ok: false, reason: "unknown" };

  if (device.deviceId) await touchDevice(companyId, device.deviceId, new Date());
  return { ok: true, reference, duplicate: false, roleTitle: area.role.title };
}

// ── The floor cookies, read on the server ────────────────────────────────────────────────────────

/** The signed AUTH_SECRET, or null when the box has none worth signing with. */
export function floorSecret(): string | null {
  return usableAuthSecret(process.env.AUTH_SECRET);
}

/** The path the floor cookies are scoped to: /<slug>/floor, or /floor when the company is the host. */
export function floorPath(slug: string): string {
  return `${companyPrefix(slug)}/floor`;
}

/** The person who signed in with a floor code in the last two minutes, or null. Never a NextUp session. */
export async function floorUserFromCookie(companyId: string): Promise<{ id: string; name: string } | null> {
  const secret = floorSecret();
  if (!secret) return null;
  const claims = verifyFloorCookie((await cookies()).get(FLOOR_USER_COOKIE)?.value, secret);
  if (!claims || claims.cid !== companyId || typeof claims.uid !== "string") return null;
  return getDb().user.findFirst({ where: { id: claims.uid, companyId, active: true }, select: { id: true, name: true } });
}

/**
 * The second limit for an anonymous browser: it can drop its cookie and be new again, so it also counts
 * by address. A paired device does not: its token cannot be made up, and a shared tablet is many people.
 */
export async function floorAddressLimit(bucket: "floorCodeAddress" | "floorStatusAddress" | "floorRaiseAddress", deviceKey: string, scope?: string): Promise<string | null> {
  if (!deviceKey.startsWith("a:")) return null;
  const address = await clientKey();
  return throttle(bucket, scope ? `${address}|${scope}` : address);
}

/**
 * The rate-limit key of this browser: `d:<device id>` when it is a paired shared device, else
 * `a:<anon id>`; the anon cookie is set when missing. Only a server action may set cookies.
 */
export async function floorDeviceOf(slug: string, companyId: string, mayWrite: boolean): Promise<FloorDevice> {
  const jar = await cookies();
  const secret = floorSecret();
  // The device cookie is what pairDeviceAction writes: `<token>.<hmac>` (signCookieValue), and the row keeps sha256(token).
  const token = secret ? readSignedValue(jar.get(FLOOR_DEVICE_COOKIE)?.value, secret) : null;
  if (token) {
    const row = await deviceByToken(companyId, hashDeviceToken(token));
    if (row) return { key: `d:${row.id}`, deviceId: row.id };
  }
  let anon = jar.get(FLOOR_ANON_COOKIE)?.value;
  if (!anon || !/^[A-Za-z0-9_-]{16,64}$/.test(anon)) {
    anon = randomBytes(18).toString("base64url");
    if (mayWrite) jar.set(FLOOR_ANON_COOKIE, anon, { httpOnly: true, sameSite: "lax", secure: servedOverHttps(), path: floorPath(slug), maxAge: 400 * 86400 });
  }
  return { key: `a:${anon}`, deviceId: null };
}
