// Planning a directory page against the company's users. Pure: no database, no fetch.
// People are matched by source key only (Graph: entraOid, else the same email; SuccessFactors:
// employeeId) - a display name is a label and is never compared.
import { needsHandle, newHandle } from "@/features/auth/handle";
import { initialsOf } from "@/features/tenant/create";
import type { DirectoryPage } from "@nextup/contracts/public";
import type { DirectorySourceKind } from "./index";

export type PlanUnit = { key: string; name: string; sort: number };
export type PlanUser = {
  id: string;
  entraOid: string | null;
  employeeId: string | null;
  email: string;
  /** SCIM only: the subject of the user's SCIM link, null when the user has none. */
  scimSubject?: string | null;
  active: boolean;
  managerId: string | null;
  dept: string;
  /** Pseudonymised: a page never changes them, whatever it says. */
  pseudonymised?: boolean;
  /** An IT console admin: a page never changes their email, everything else follows the directory. */
  isStackAdmin?: boolean;
  /** Optional: when missing, the field is not compared. */
  name?: string;
  line?: string;
};

/**
 * The unit whose name or key equals `department` (case-insensitive, trimmed, first by sort) - the same
 * comparison as `jitSeatRole` in features/auth/entra.ts. Null for an empty or unknown one.
 */
function unitForDepartment<U extends { key: string; name: string; sort: number }>(
  units: readonly U[],
  department: string | null | undefined,
): U | null {
  const want = (department ?? "").trim().toLowerCase();
  if (!want) return null;
  return [...units].sort((a, b) => a.sort - b.sort).find((u) => u.name.toLowerCase() === want || u.key.toLowerCase() === want) ?? null;
}

/** A user in the plan: one that exists (by id) or one the plan creates (by index into `creates`). */
export type PlanRef = { userId: string } | { create: number };

type PlanCreate = {
  externalId: string;
  name: string;
  email: string;
  dept: string;
  line: string;
  role: "member";
  handle: string;
  ini: string;
  entraOid: string | null;
  employeeId: string | null;
};
type PlanUpdate = {
  userId: string;
  /** Only what changed. `active: true` is a comeback (the writer also clears deactivatedAt). */
  fields: Partial<{ name: string; email: string; dept: string; line: string; entraOid: string; employeeId: string; active: true }>;
};
type PlanSkip = { externalId: string; reason: "no-unit" | "no-email" | "email-taken" | "duplicate" | "inactive" };

export type DirectoryPlan = {
  creates: PlanCreate[];
  updates: PlanUpdate[];
  /** Only where the manager differs from what is stored (or a new user has one). `manager` null = none. */
  managers: { who: PlanRef; manager: PlanRef | null }[];
  /** Ids of active users the page switches off. */
  leavers: string[];
  skipped: PlanSkip[];
  /** SCIM only: existing users without a SCIM link that the page matched by email; the writer links them. */
  links: { userId: string; subject: string }[];
  /** Ids of every existing user the page named (matched, changed or not): the writer stamps directorySyncedAt. */
  seen: string[];
  /** Entries whose manager is named but not known yet (a later page, or skipped): the stored manager stands. */
  unknownManagers: number;
};

/** The people a round could not place yet. A delta names a person once, so the cursor waits for them. */
export type Held = { noUnit: number; noEmail: number; emailTaken: number; unknownManager: number };
export const NOBODY_HELD: Held = { noUnit: 0, noEmail: 0, emailTaken: 0, unknownManager: 0 };

export function heldOf(plan: DirectoryPlan): Held {
  const count = (reason: PlanSkip["reason"]) => plan.skipped.filter((s) => s.reason === reason).length;
  return { noUnit: count("no-unit"), noEmail: count("no-email"), emailTaken: count("email-taken"), unknownManager: plan.unknownManagers };
}

export const addHeld = (a: Held, b: Held): Held => ({
  noUnit: a.noUnit + b.noUnit,
  noEmail: a.noEmail + b.noEmail,
  emailTaken: a.emailTaken + b.emailTaken,
  unknownManager: a.unknownManager + b.unknownManager,
});

/** What the console shows about them, or null when nobody is held. Counts only, never a name. */
export function heldSentence(h: Held): string | null {
  const total = h.noUnit + h.noEmail + h.emailTaken + h.unknownManager;
  if (total === 0) return null;
  const parts = [
    [h.noUnit, "no unit"],
    [h.noEmail, "no email"],
    [h.emailTaken, "email in use"],
    [h.unknownManager, "manager not known yet"],
  ].filter(([n]) => n !== 0).map(([n, what]) => `${n} ${what}`);
  return `${total} ${total === 1 ? "person" : "people"} not synced yet: ${parts.join(", ")}. The sync tries again every round.`;
}

const lower = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

type Entry = DirectoryPage["entries"][number];

/** How the page's entries find existing users: by source key, and where the source allows it by email. */
function userIndex(source: DirectorySourceKind, users: readonly PlanUser[]) {
  const keyOf = (u: PlanUser) => (source === "successfactors" ? u.employeeId : source === "scim" ? (u.scimSubject ?? null) : u.entraOid);
  const byKey = new Map<string, PlanUser>();
  for (const u of users) {
    const k = keyOf(u);
    if (k) byKey.set(k, u);
  }
  // Graph and SCIM: a user the source never bound is found by the same email, lower case.
  const byEmail = new Map<string, PlanUser>();
  if (source === "graph") for (const u of users) if (!u.entraOid) byEmail.set(lower(u.email), u);
  if (source === "scim") for (const u of users) if (!u.scimSubject) byEmail.set(lower(u.email), u);
  // SuccessFactors: an active member without a personnel number, once, by the same email.
  const sfxByEmail = new Map<string, PlanUser[]>();
  if (source === "successfactors") {
    for (const u of users) {
      if (!u.active || u.employeeId) continue;
      const k = lower(u.email);
      sfxByEmail.set(k, [...(sfxByEmail.get(k) ?? []), u]);
    }
  }
  return { byKey, byEmail, sfxByEmail };
}

/** What planning one page keeps track of while it walks the entries. */
type DeltaRun = ReturnType<typeof userIndex> & {
  source: DirectorySourceKind;
  users: readonly PlanUser[];
  units: readonly PlanUnit[];
  removed: Set<string>;
  plan: DirectoryPlan;
  emailsInUse: Set<string>;
  handles: Set<string>;
  /** The personnel number if no user holds it yet (then it is taken), else null. */
  employeeIdFree: (v: string | null | undefined) => string | null;
  /** User ids already matched by an earlier entry. */
  claimed: Set<string>;
  /** Entry externalId -> the user it became. */
  refOf: Map<string, PlanRef>;
  resolved: { entry: Entry; ref: PlanRef; current: PlanUser | null }[];
};

function deltaRun(input: { source: DirectorySourceKind; page: DirectoryPage; users: PlanUser[]; units: PlanUnit[]; takenHandles: string[] }): DeltaRun {
  const { source, users } = input;
  // The personnel number is unique per company: one already held by another user is not written again.
  const employeeIds = new Set(users.flatMap((u) => (u.employeeId ? [u.employeeId] : [])));
  return {
    ...userIndex(source, users), source, users, units: input.units,
    removed: new Set(input.page.removedExternalIds),
    plan: { creates: [], updates: [], managers: [], leavers: [], skipped: [], links: [], seen: [], unknownManagers: 0 },
    emailsInUse: new Set(users.map((u) => lower(u.email))),
    handles: new Set(input.takenHandles),
    employeeIdFree: (v) => {
      const id = (v ?? "").trim();
      if (!id || employeeIds.has(id)) return null;
      employeeIds.add(id);
      return id;
    },
    claimed: new Set(), refOf: new Map(), resolved: [],
  };
}

/** The existing user an entry names, and whether a SCIM match by email is to be linked. */
function matchEntry(run: DeltaRun, e: Entry): { u: PlanUser | undefined; linking: boolean } {
  const { source, claimed } = run;
  let u = run.byKey.get(e.externalId);
  let linking = false;
  if (!u && (source === "graph" || source === "scim") && e.email) {
    const byMail = run.byEmail.get(lower(e.email));
    if (byMail && !claimed.has(byMail.id)) { u = byMail; linking = source === "scim"; }
  }
  if (!u && source === "successfactors" && e.email && e.active && !run.removed.has(e.externalId)) {
    const cands = run.sfxByEmail.get(lower(e.email)) ?? [];
    if (cands.length === 1 && !claimed.has(cands[0].id)) u = cands[0];
  }
  return { u, linking };
}

/** An entry nobody matches: a new member, or why it is skipped. */
function planCreate(run: DeltaRun, e: Entry, unit: PlanUnit | null, leaving: boolean) {
  const { plan, source } = run;
  if (leaving) { plan.skipped.push({ externalId: e.externalId, reason: "inactive" }); return; }
  if (!unit) { plan.skipped.push({ externalId: e.externalId, reason: "no-unit" }); return; }
  const email = lower(e.email);
  if (!email) { plan.skipped.push({ externalId: e.externalId, reason: "no-email" }); return; }
  if (run.emailsInUse.has(email)) { plan.skipped.push({ externalId: e.externalId, reason: "email-taken" }); return; }
  run.emailsInUse.add(email);
  const handle = needsHandle("member") ? newHandle(run.handles) : "";
  run.handles.add(handle);
  plan.creates.push({
    externalId: e.externalId, name: e.displayName, email, dept: unit.key, line: e.jobTitle ?? "", role: "member", handle,
    ini: initialsOf(e.displayName),
    entraOid: source === "graph" ? e.externalId : null,
    employeeId: source === "successfactors" ? e.externalId : run.employeeIdFree(e.employeeId),
  });
  const ref: PlanRef = { create: plan.creates.length - 1 };
  run.refOf.set(e.externalId, ref);
  run.resolved.push({ entry: e, ref, current: null });
}

/** What the entry changes on a matched, staying user. */
function changedFields(run: DeltaRun, u: PlanUser, e: Entry, unit: PlanUnit | null): PlanUpdate["fields"] {
  const { source } = run;
  const fields: PlanUpdate["fields"] = {};
  if (u.name !== undefined && u.name !== e.displayName) fields.name = e.displayName;
  const email = lower(e.email);
  if (email && !u.isStackAdmin && email !== lower(u.email) && !run.emailsInUse.has(email)) { fields.email = email; run.emailsInUse.add(email); }
  // SCIM sends partial documents: an unknown or missing department leaves the unit alone.
  const dept = unit ? unit.key : source === "scim" ? u.dept : "";
  if (dept !== u.dept) fields.dept = dept;
  const line = e.jobTitle ?? "";
  if (u.line !== undefined && u.line !== line) fields.line = line;
  // A user found by email is bound to the source key now; a SuccessFactors one gets its personnel number.
  if (source === "graph" && u.entraOid !== e.externalId) fields.entraOid = e.externalId;
  if (source === "successfactors" && u.employeeId !== e.externalId) fields.employeeId = e.externalId;
  if ((source === "graph" || source === "scim") && u.employeeId !== (e.employeeId ?? null)) {
    const id = run.employeeIdFree(e.employeeId);
    if (id) fields.employeeId = id;
  }
  if (!u.active) fields.active = true;
  return fields;
}

/** One entry of the page: skipped, created, a leaver, or an update of the user it matches. */
function planEntry(run: DeltaRun, e: Entry) {
  const { plan } = run;
  if (run.refOf.has(e.externalId)) { plan.skipped.push({ externalId: e.externalId, reason: "duplicate" }); return; }
  const { u, linking } = matchEntry(run, e);
  if (u && run.claimed.has(u.id)) { plan.skipped.push({ externalId: e.externalId, reason: "duplicate" }); return; }
  if (u?.pseudonymised) { plan.skipped.push({ externalId: e.externalId, reason: "inactive" }); return; }
  const leaving = !e.active || run.removed.has(e.externalId);
  const unit = unitForDepartment(run.units, e.department);
  if (!u) { planCreate(run, e, unit, leaving); return; }

  run.claimed.add(u.id);
  plan.seen.push(u.id);
  // A leaver found only by email stays unlinked: nothing to bind it for.
  if (linking && !leaving) plan.links.push({ userId: u.id, subject: e.externalId });
  const ref: PlanRef = { userId: u.id };
  run.refOf.set(e.externalId, ref);
  if (leaving) {
    if (u.active) plan.leavers.push(u.id);
    return;
  }
  run.resolved.push({ entry: e, ref, current: u });
  const fields = changedFields(run, u, e, unit);
  // Linking an existing member is a change even when no field differs.
  if (Object.keys(fields).length > 0 || linking) plan.updates.push({ userId: u.id, fields });
}

/** An id that is only named in removedExternalIds (Graph sends no entry for a deleted user) is a leaver too. */
function planRemovedOnly(run: DeltaRun) {
  for (const id of run.removed) {
    if (run.refOf.has(id)) continue;
    const u = run.byKey.get(id);
    if (!u || run.claimed.has(u.id)) continue;
    run.claimed.add(u.id);
    run.plan.seen.push(u.id);
    if (u.active) run.plan.leavers.push(u.id);
  }
}

/** Managers after the whole page: the entry's manager is the user with that source key, else none. */
function planManagers(run: DeltaRun) {
  const { plan } = run;
  const resolveKey = (externalId: string): PlanRef | null => {
    const r = run.refOf.get(externalId);
    if (r) return r;
    // SCIM: a manager without a SCIM link is named by the user id (the SCIM id).
    const u = run.byKey.get(externalId) ?? (run.source === "scim" ? run.users.find((x) => x.id === externalId) : undefined);
    return u ? { userId: u.id } : null;
  };
  const same = (a: PlanRef | null, b: PlanRef | null) =>
    a === null || b === null ? a === b : "userId" in a ? "userId" in b && a.userId === b.userId : "create" in b && a.create === b.create;
  for (const { entry, ref, current } of run.resolved) {
    if (entry.managerUnchanged) continue;
    let manager = entry.managerExternalId ? resolveKey(entry.managerExternalId) : null;
    if (entry.managerExternalId && !manager) {
      plan.unknownManagers += 1;
      continue;
    }
    if (manager && same(manager, ref)) manager = null;
    const now: PlanRef | null = current?.managerId ? { userId: current.managerId } : null;
    if (current ? !same(manager, now) : manager !== null) plan.managers.push({ who: ref, manager });
  }
}

export function planDirectoryDelta(input: {
  source: DirectorySourceKind;
  page: DirectoryPage;
  users: PlanUser[];
  units: PlanUnit[];
  takenHandles: string[];
}): DirectoryPlan {
  const run = deltaRun(input);
  for (const e of input.page.entries) planEntry(run, e);
  planRemovedOnly(run);
  planManagers(run);
  return run.plan;
}
