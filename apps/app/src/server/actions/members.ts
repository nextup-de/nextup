"use server";
// Settings -> Members: a company's managers look after their own people - list them, add one,
// change a role, hand out a personal login code. /admin can do the same across every company;
// this is the in-company version, so onboarding a pilot does not need us.
//
// The role is re-read from the database on every call, not taken from the session cookie: the
// cookie carries the role the person had when they logged in, and a manager demoted a minute ago
// must not keep handing out codes until their session expires.
import { revalidatePath } from "next/cache";
import { revalidateSetup } from "@/server/setup-paths";
import { needsHandle, newHandle } from "@/features/auth/handle";
import { getViewerFor } from "@/features/auth/session";
import { generateLoginCode, hashLoginCode } from "@/features/auth/login-code";
import { initialsOf, seedNameWarnings } from "@/features/tenant/create";
import { isRole, reactivateProblem, roleChangeProblem, validateNewMember, type Member } from "@/features/tenant/members";
import { companySeed } from "@/lib/db/companies";
import type { Seed } from "@/features/company/types";
import { getDb, hasDatabase } from "@/lib/db/client";
import { byId, readAll } from "@/lib/db/paged";
import { isConsoleAdmin } from "@/server/console-admin";
import { deactivateUser } from "@/server/directory/apply";
import { pseudonymOf } from "@/lib/db/pseudonymise";
import { hasVerifiedEmail } from "@/features/privacy/export";
import { linkSeat } from "@/lib/db/org-edit";
import { loadOpenedAt, mailInvitation } from "@/server/setup-open";
import { getLocale } from "@/i18n/server";
import { createT, type MessageKey } from "@/i18n";
import { fromDirectory, memberEditProblem } from "@/features/tenant/member-edit";
import { recordAudit, settingsActor } from "@/server/audit/record";
import { audited } from "./settings/audited";
import { companyAdminOf } from "./settings/guard";
import { sameText } from "@/lib/db/exact-match";
import { type ActionResult, fail, ok } from "@/lib/action-result";
import { z } from "zod";
import { formArgs, parseInput } from "./input";

// The forms' text fields, every one this file reads; a refusal is the state's own error (or problem), errors.badInput in the request's language.
const SlugInput = z.tuple([z.string()]);
const CodeInput = formArgs("slug", "userId");
const RoleInput = formArgs("slug", "userId", "role");
const AddInput = formArgs("slug", "name", "email", "role", "dept");
const SeatInput = formArgs("slug", "userId", "seatId", "intent");
const UserInput = formArgs("slug", "userId");
const DetailsInput = formArgs("slug", "userId", "name", "email");

/** A message of this file's actions, in the language of the request. */
async function say(key: MessageKey, params?: Record<string, string | number>): Promise<string> {
  return createT(await getLocale())(key, params);
}

export type SeatLabel = { id: string; label: string };
export type MemberRow = Member & {
  dept: string; codeIssuedAt: string | null; microsoft: boolean; active: boolean;
  /** An address a data export can be mailed to; the address itself is already in `email`. */
  hasEmail: boolean;
  /** ISO time the person was pseudonymised, or null. The name is then the pseudonym label. */
  pseudonymisedAt: string | null;
  /** The seats this member holds (OrgRoleHolder rows, by sort). */
  seats: SeatLabel[];
  /** Their invitation waits for "Open NextUp". */
  held: boolean;
  /** The person comes from the directory (a sync or Microsoft sign-in): their name and email are corrected there. */
  fromDirectory: boolean;
};

type Manager = { userId: string; companyId: string; slug: string };

/** The signed-in person, if they are a manager of `slug` right now according to the database. */
async function managerOf(slug: string): Promise<Manager | null> {
  if (!hasDatabase()) return null;
  const viewer = await getViewerFor(slug);
  if (!viewer) return null;
  const me = await getDb().user.findFirst({
    where: { id: viewer.userId, companyId: viewer.companyId },
    select: { role: true },
  });
  return me?.role === "manager" ? { userId: viewer.userId, companyId: viewer.companyId, slug } : null;
}

/** A handle no one in the company has yet. */
async function freshHandle(companyId: string): Promise<string> {
  const taken = await readAll((page) => getDb().user.findMany({ where: { companyId, handle: { not: null } }, select: { id: true, handle: true }, orderBy: { id: "asc" }, ...page }), byId);
  return newHandle(taken.flatMap((t) => (t.handle ? [t.handle] : [])));
}

async function membersOf(companyId: string): Promise<MemberRow[]> {
  const held = await readAll((page) => getDb().orgRoleHolder.findMany({
    where: { companyId, userId: { not: null } },
    orderBy: [{ sort: "asc" }, { id: "asc" }],
    select: { id: true, name: true, userId: true, role: { select: { title: true } } },
    ...page,
  }), byId);
  const rows = await readAll((page) => getDb().user.findMany({
    where: { companyId },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, email: true, role: true, dept: true, loginCodeAt: true, entraOid: true, active: true, directorySyncedAt: true, invitationHeldAt: true },
    ...page,
  }), byId);
  const pseudonyms = await pseudonymOf(companyId, rows.map((u) => u.id));
  return rows
    .filter((u) => isRole(u.role))
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role as Member["role"],
      dept: u.dept,
      codeIssuedAt: u.loginCodeAt?.toISOString() ?? null,
      microsoft: Boolean(u.entraOid),
      active: u.active,
      hasEmail: !pseudonyms.has(u.id) && hasVerifiedEmail(u),
      pseudonymisedAt: pseudonyms.get(u.id)?.at.toISOString() ?? null,
      seats: held.filter((h) => h.userId === u.id).map((h) => ({ id: h.id, label: `${h.role.title} · ${h.name}` })),
      held: u.invitationHeldAt !== null,
      fromDirectory: fromDirectory(u),
    }));
}

/** Seats nobody holds, for the "link a seat" choice. */
async function freeSeatsOf(companyId: string): Promise<SeatLabel[]> {
  const rows = await readAll((page) => getDb().orgRoleHolder.findMany({
    where: { companyId, userId: null },
    orderBy: [{ sort: "asc" }, { id: "asc" }],
    select: { id: true, name: true, role: { select: { title: true } } },
    ...page,
  }), byId);
  return rows.map((h) => ({ id: h.id, label: `${h.role.title} · ${h.name}` }));
}

export type MembersPage =
  | { status: "ok"; me: string; members: MemberRow[]; freeSeats: SeatLabel[] }
  | { status: "no-database" }
  | { status: "forbidden" };

/** What the Members page renders. Addresses only ever reach a manager of this company. */
export async function loadMembers(slug: string): Promise<MembersPage> {
  if (!parseInput(SlugInput, [slug])) return { status: "forbidden" };
  if (!hasDatabase()) return { status: "no-database" };
  const manager = await managerOf(slug);
  if (!manager) return { status: "forbidden" };
  return { status: "ok", me: manager.userId, members: await membersOf(manager.companyId), freeSeats: await freeSeatsOf(manager.companyId) };
}

/** A refusal of a members action carries the sentence to show, already in the viewer's language. */
export type CodeState = ActionResult<{ name: string; code: string }, string>;

/** A new personal login code. The previous one stops working at once. Shown once. */
export async function issueMemberCodeAction(_prev: CodeState | null, form: FormData): Promise<CodeState> {
  if (!parseInput(CodeInput, [_prev, form])) return fail(await say("errors.badInput"));
  const manager = await managerOf(String(form.get("slug") ?? ""));
  if (!manager) return fail(await say("settings.memberForbidden"));
  const user = await getDb().user.findFirst({
    where: { id: String(form.get("userId") ?? ""), companyId: manager.companyId },
    select: { id: true, name: true },
  });
  if (!user) return fail(await say("settings.memberNoSuchPerson"));
  if (await isConsoleAdmin(manager.companyId, user.id)) return fail(await say("settings.memberConsoleAdmin"));

  const code = generateLoginCode(manager.slug);
  const saved = await audited(
    manager.companyId,
    () => ({ actor: settingsActor(manager), action: "audit.member.code", target: { kind: "user", id: user.id }, changes: {}, source: "settings" }),
    (tx) => tx.user.update({
      where: { id: user.id, companyId: manager.companyId },
      // A code handed out by hand ends the wait for "Open NextUp": their mail would replace this code.
      data: { loginCodeHash: hashLoginCode(code), loginCodeAt: new Date(), invitationHeldAt: null },
    }),
  );
  if (!saved.ok) return fail(await say("settings.memberAuditFailed"));
  revalidatePath(`/${manager.slug}/settings/members`);
  revalidateSetup();
  return ok({ name: user.name, code });
}

/** The data is the sentence that says what changed. */
export type RoleState = ActionResult<string, string>;

/** Takes effect at the person's next login - the session cookie carries the role it was issued with. */
export async function setMemberRoleAction(_prev: RoleState | null, form: FormData): Promise<RoleState> {
  if (!parseInput(RoleInput, [_prev, form])) return fail(await say("errors.badInput"));
  const manager = await managerOf(String(form.get("slug") ?? ""));
  if (!manager) return fail(await say("settings.memberForbidden"));
  const userId = String(form.get("userId") ?? "");
  const role = String(form.get("role") ?? "");
  if (await isConsoleAdmin(manager.companyId, userId)) return fail(await say("settings.memberConsoleAdmin"));

  const members = await membersOf(manager.companyId);
  const problem = roleChangeProblem(members, manager.userId, userId, role);
  if (problem) return fail(problem);

  // A user who becomes a member gets a handle if they have none; an existing handle never changes.
  const before = await getDb().user.findFirst({ where: { id: userId, companyId: manager.companyId }, select: { handle: true } });
  const handle = isRole(role) && needsHandle(role) && before && !before.handle ? await freshHandle(manager.companyId) : null;
  const wasRole = members.find((m) => m.id === userId)?.role ?? null;
  const saved = await audited(
    manager.companyId,
    () => ({ actor: settingsActor(manager), action: "audit.member.role", target: { kind: "user", id: userId }, changes: { role: { before: wasRole, after: role } }, source: "settings" }),
    (tx) => tx.user.update({ where: { id: userId, companyId: manager.companyId }, data: { role, ...(handle ? { handle } : {}) } }),
  );
  if (!saved.ok) return fail(await say("settings.memberAuditFailed"));
  revalidatePath(`/${manager.slug}/settings/members`);
  revalidateSetup();
  return ok(`${members.find((m) => m.id === userId)?.name} is now a ${role}. It applies from their next login.`);
}

/** A refusal lists every problem with the form, each a sentence to show. */
export type AddState = ActionResult<{ added: { name: string; code: string }; warnings: string[] }, "refused", { problems: string[] }>;

type Scope = { companyId: string; slug: string };

/** Validates and creates one member with a fresh login code; the code is returned, never stored. */
async function createMember(manager: Scope & { userId: string }, form: FormData, action: "audit.member.added" | "audit.member.invited", holdInvitation = false): Promise<ActionResult<{ added: { name: string; code: string }; warnings: string[]; email: string }, "refused", { problems: string[] }>> {
  const person = {
    name: String(form.get("name") ?? "").trim(),
    email: String(form.get("email") ?? "").trim(),
    role: String(form.get("role") ?? "member") as Member["role"],
    dept: String(form.get("dept") ?? "").trim(),
  };
  const problems = validateNewMember(person, await membersOf(manager.companyId));
  if (problems.length) return fail("refused", { problems });

  const company = await getDb().company.findUnique({ where: { id: manager.companyId }, select: { id: true, seedJson: true } });
  // Only for the "their inbox will look empty" warning - a seed that fails to parse skips it.
  let seed: Seed | null = null;
  try {
    seed = company ? await companySeed(company) : null;
  } catch {
    seed = null;
  }

  const code = generateLoginCode(manager.slug);
  const handle = needsHandle(person.role) ? await freshHandle(manager.companyId) : null;
  // The row names the new person by user id only; their name and email stay in the user table.
  const saved = await audited(
    manager.companyId,
    (created: { id: string }) => ({ actor: settingsActor(manager), action, target: { kind: "user", id: created.id }, changes: {}, source: "settings" }),
    (tx) => tx.user.create({
      data: {
        companyId: manager.companyId,
        name: person.name,
        email: person.email.toLowerCase(),
        role: person.role,
        dept: person.dept,
        ...(handle ? { handle } : {}),
        ini: initialsOf(person.name),
        loginCodeHash: hashLoginCode(code),
        loginCodeAt: new Date(),
        ...(holdInvitation ? { invitationHeldAt: new Date() } : {}),
      },
      select: { id: true },
    }),
  );
  if (!saved.ok) return fail("refused", { problems: [await say("settings.memberAuditFailed")] });
  revalidatePath(`/${manager.slug}/settings/members`);
  revalidateSetup();
  return ok({ added: { name: person.name, code }, warnings: seed ? seedNameWarnings(seed, [person]) : [], email: person.email.toLowerCase() });
}

/** Adds a person and issues their first login code in one step - there is no code-less state worth having. */
export async function addMemberAction(_prev: AddState | null, form: FormData): Promise<AddState> {
  if (!parseInput(AddInput, [_prev, form])) return fail("refused", { problems: [await say("errors.badInput")] });
  const manager = await managerOf(String(form.get("slug") ?? ""));
  if (!manager) return fail("refused", { problems: [await say("settings.memberForbidden")] });
  const created = await createMember(manager, form, "audit.member.added");
  if (!created.ok) return created;
  return ok({ added: created.data.added, warnings: created.data.warnings });
}

/** `held`: added, and the invitation waits for "Open NextUp". No code leaves: Open mails a new one. */
export type InviteState = ActionResult<
  { added: { name: string; code: string }; warnings: string[]; mailed?: boolean; mailError?: string; held?: boolean },
  "refused",
  { problems: string[] }
>;

/**
 * Add, then mail the person their code and the company's login address. While the company is
 * closed only a setup person gets the mail: anyone else could not sign in with it, so theirs waits for Open.
 */
export async function inviteMemberAction(_prev: InviteState | null, form: FormData): Promise<InviteState> {
  if (!parseInput(AddInput, [_prev, form])) return fail("refused", { problems: [await say("errors.badInput")] });
  const admin = await companyAdminOf(String(form.get("slug") ?? ""));
  if (!admin) return fail("refused", { problems: [await say("settings.memberForbidden")] });
  const hold = (await loadOpenedAt(admin.companyId)) === null && String(form.get("role") ?? "member") !== "manager";
  const created = await createMember({ companyId: admin.companyId, slug: admin.companySlug, userId: admin.userId }, form, "audit.member.invited", hold);
  if (!created.ok) return created;
  const { email, ...result } = created.data;
  if (!email) return ok(result);
  if (hold) return ok({ ...result, added: { name: result.added.name, code: "" }, held: true });

  const company = await getDb().company.findUnique({ where: { id: admin.companyId }, select: { name: true } });
  const sent = await mailInvitation({ id: admin.companyId, slug: admin.companySlug, name: company?.name ?? admin.companySlug }, { name: result.added.name, email }, result.added.code);
  return ok(sent.ok ? { ...result, mailed: true } : { ...result, mailed: false, mailError: sent.error });
}

export type SeatState = ActionResult<null, string>;

/** Link a free seat to a member, or (intent "unlink") clear a seat that member holds. Through linkSeat. */
export async function memberSeatAction(_prev: SeatState | null, form: FormData): Promise<SeatState> {
  if (!parseInput(SeatInput, [_prev, form])) return fail(await say("errors.badInput"));
  const admin = await companyAdminOf(String(form.get("slug") ?? ""));
  if (!admin) return fail(await say("settings.memberForbidden"));
  const userId = String(form.get("userId") ?? "");
  const seatId = String(form.get("seatId") ?? "");
  const unlink = form.get("intent") === "unlink";
  const seat = await getDb().orgRoleHolder.findFirst({ where: { id: seatId, companyId: admin.companyId }, select: { userId: true } });
  if (!seat) return fail(await say("settings.memberNoSuchSeat"));
  if (unlink ? seat.userId !== userId : seat.userId !== null) return fail(await say(unlink ? "settings.memberNotHoldSeat" : "settings.memberSeatTaken"));
  const after = unlink ? null : userId;
  const saved = await audited(
    admin.companyId,
    (ok: boolean) => (ok ? { actor: settingsActor(admin), action: "audit.member.seat", target: { kind: "seat", id: seatId }, changes: { userId: { before: seat.userId, after } }, source: "settings" } : null),
    (tx) => linkSeat(admin.companyId, seatId, after, tx),
  );
  if (!saved.ok) return fail(await say("settings.memberAuditFailed"));
  if (!saved.value) return fail(await say("settings.seatErrMember"));
  revalidatePath(`/${admin.companySlug}/settings/members`);
  revalidateSetup();
  return ok();
}

/** The data is the sentence that says what happened. */
export type RemoveState = ActionResult<string, string>;

/** The leaver path of the directory sync for one person: inactive, seats vacated, open cases handed. Never oneself. */
export async function deactivateMemberAction(_prev: RemoveState | null, form: FormData): Promise<RemoveState> {
  if (!parseInput(UserInput, [_prev, form])) return fail(await say("errors.badInput"));
  const manager = await managerOf(String(form.get("slug") ?? ""));
  if (!manager) return fail(await say("settings.memberForbidden"));
  const userId = String(form.get("userId") ?? "");
  if (userId === manager.userId) return fail(await say("settings.memberSelfDeactivate"));
  const user = await getDb().user.findFirst({ where: { id: userId, companyId: manager.companyId }, select: { name: true, active: true } });
  if (!user) return fail(await say("settings.memberNoSuchPerson"));
  if (!user.active) return fail(await say("settings.memberInactiveAlready", { name: user.name }));
  if (await isConsoleAdmin(manager.companyId, userId)) return fail(await say("settings.memberConsoleAdmin"));
  // The user switch-off and the audit row commit together; the hand-over of open cases follows (idempotent events).
  let failed = false;
  await deactivateUser(manager.companyId, userId, new Date(), async (tx) => {
    try {
      await recordAudit(manager.companyId, { actor: settingsActor(manager), action: "audit.member.deactivated", target: { kind: "user", id: userId }, changes: {}, source: "settings" }, tx);
    } catch (err) {
      console.error(`[audit] audit.member.deactivated not written: ${err instanceof Error ? err.message : String(err)}`);
      failed = true;
      throw err;
    }
  }).catch((err: unknown) => {
    if (!failed) throw err;
  });
  if (failed) return fail(await say("settings.memberAuditFailed"));
  revalidatePath(`/${manager.slug}/settings/members`);
  revalidateSetup();
  return ok(`${user.name} is deactivated. Their open cases were handed on where someone else holds the role.`);
}

/**
 * Switches an inactive person on again. Their old login code is cleared, so a code that was lost is not
 * silently valid again: a manager issues a new one. Their seats stay vacant until someone links them.
 * A console admin may come back this way too: with no code they cannot sign in until the console issues one.
 */
export async function reactivateMemberAction(_prev: RemoveState | null, form: FormData): Promise<RemoveState> {
  if (!parseInput(UserInput, [_prev, form])) return fail(await say("errors.badInput"));
  const manager = await managerOf(String(form.get("slug") ?? ""));
  if (!manager) return fail(await say("settings.memberForbidden"));
  const userId = String(form.get("userId") ?? "");
  const user = await getDb().user.findFirst({ where: { id: userId, companyId: manager.companyId }, select: { name: true, active: true } });
  const pseudonymised = (await pseudonymOf(manager.companyId, [userId])).has(userId);
  const problem = reactivateProblem(user && { ...user, pseudonymised }, userId === manager.userId);
  if (problem || !user) return fail(problem ?? await say("settings.memberNoSuchPerson"));
  const saved = await audited(
    manager.companyId,
    () => ({ actor: settingsActor(manager), action: "audit.member.reactivated", target: { kind: "user", id: userId }, changes: {}, source: "settings" }),
    (tx) => tx.user.updateMany({
      where: { id: userId, companyId: manager.companyId, active: false },
      data: { active: true, deactivatedAt: null, loginCodeHash: null, loginCodeAt: null },
    }),
  );
  if (!saved.ok) return fail(await say("settings.memberAuditFailed"));
  revalidatePath(`/${manager.slug}/settings/members`);
  revalidateSetup();
  return ok(`${user.name} is active again. Their old login code no longer works: issue a new one, and link their seats in Org.`);
}

/** Removes an inactive person. Their events stay with the label; the link to the user is cleared (SetNull). */
export async function deleteMemberAction(_prev: RemoveState | null, form: FormData): Promise<RemoveState> {
  if (!parseInput(UserInput, [_prev, form])) return fail(await say("errors.badInput"));
  const manager = await managerOf(String(form.get("slug") ?? ""));
  if (!manager) return fail(await say("settings.memberForbidden"));
  const userId = String(form.get("userId") ?? "");
  if (userId === manager.userId) return fail(await say("settings.memberSelfDelete"));
  const user = await getDb().user.findFirst({ where: { id: userId, companyId: manager.companyId }, select: { name: true, active: true } });
  if (!user) return fail(await say("settings.memberNoSuchPerson"));
  if (user.active) return fail(await say("settings.memberStillActive", { name: user.name }));
  const saved = await audited(
    manager.companyId,
    () => ({ actor: settingsActor(manager), action: "audit.member.deleted", target: { kind: "user", id: userId }, changes: {}, source: "settings" }),
    async (tx) => {
      await tx.orgRoleHolder.updateMany({ where: { companyId: manager.companyId, userId }, data: { userId: null } });
      await tx.user.delete({ where: { id: userId, companyId: manager.companyId } });
    },
  );
  if (!saved.ok) return fail(await say("settings.memberAuditFailed"));
  revalidatePath(`/${manager.slug}/settings/members`);
  revalidateSetup();
  return ok(`${user.name} is deleted.`);
}

export type EditState = ActionResult<null, string>;

/**
 * Corrects the name and the email of a person NextUp created itself. A person from the directory is
 * corrected at the source, a pseudonymised one not at all. Only a company admin; the change and its one audit row
 * (the fields that changed, before and after) commit together. Nothing changed: nothing is written.
 */
export async function saveMemberDetailsAction(_prev: EditState | null, form: FormData): Promise<EditState> {
  if (!parseInput(DetailsInput, [_prev, form])) return fail(await say("errors.badInput"));
  const admin = await companyAdminOf(String(form.get("slug") ?? ""));
  if (!admin) return fail(await say("settings.memberForbidden"));
  const userId = String(form.get("userId") ?? "");
  const input = { name: String(form.get("name") ?? ""), email: String(form.get("email") ?? "") };

  const user = await getDb().user.findFirst({
    where: { id: userId, companyId: admin.companyId },
    select: { name: true, email: true, entraOid: true, directorySyncedAt: true },
  });
  if (!user) return fail(await say("settings.memberNoSuchPerson"));
  if (await isConsoleAdmin(admin.companyId, userId)) return fail(await say("settings.memberConsoleAdmin"));
  const pseudonymisedAt = (await pseudonymOf(admin.companyId, [userId])).get(userId)?.at ?? null;
  const email = input.email.trim().toLowerCase();
  const taken = email !== "" && (await getDb().user.findFirst({
    where: { companyId: admin.companyId, id: { not: userId }, email: sameText(email) },
    select: { id: true },
  })) !== null;
  const problem = memberEditProblem(input, { entraOid: user.entraOid, directorySyncedAt: user.directorySyncedAt, pseudonymisedAt }, taken);
  if (problem) return fail(await say(problem));

  const name = input.name.trim();
  const changes: { name?: { before: string; after: string }; email?: { before: string; after: string } } = {};
  if (name !== user.name) changes.name = { before: user.name, after: name };
  if (email !== user.email) changes.email = { before: user.email, after: email };
  if (!changes.name && !changes.email) return ok();

  const saved = await audited(
    admin.companyId,
    () => ({ actor: settingsActor(admin), action: "audit.member.saved", target: { kind: "user", id: userId }, changes, source: "settings" }),
    (tx) => tx.user.update({
      where: { id: userId, companyId: admin.companyId },
      data: { ...(changes.name ? { name, ini: initialsOf(name) } : {}), ...(changes.email ? { email } : {}) },
    }),
  );
  if (!saved.ok) return fail(await say("settings.memberAuditFailed"));
  revalidatePath(`/${admin.companySlug}/settings/members`);
  revalidateSetup();
  return ok();
}
