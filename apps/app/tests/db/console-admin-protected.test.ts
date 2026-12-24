// A company manager must not be able to become an IT console admin (review of 22 Dec 2026): the console takes a login code
// and an authenticator code, so nobody may renew the one, clear the other or change the person behind them from the
// company settings, the CSV import or SCIM. The console itself still can.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/features/auth/session";
import { toSeedJson } from "@/features/company/parse";
import { SEED } from "@/features/demo/seed";

let viewer: Viewer | null = null;
let console_ = false;
let locale: "en" | "de" = "en";
vi.mock("@/features/auth/session", () => ({ getViewerFor: vi.fn(async (slug: string) => (viewer && viewer.companySlug === slug ? viewer : null)) }));
vi.mock("@/server/admin-auth", () => ({ isAdmin: vi.fn(async () => console_), noteAdminSignOut: vi.fn() }));
vi.mock("@/server/console-write", () => ({ consoleWriteRefusal: vi.fn(async () => (console_ ? null : "refused")) }));
vi.mock("@/server/audit/record", async (actual) => ({
  ...(await actual<typeof import("@/server/audit/record")>()),
  consoleActor: vi.fn(async () => ({ kind: "console", userId: null })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/i18n/server", async (orig) => ({ ...(await orig<typeof import("@/i18n/server")>()), getLocale: vi.fn(async () => locale) }));

import { hashLoginCode } from "@/features/auth/login-code";
import { getDb } from "@/lib/db/client";
import type { ResolvedToken } from "@/lib/db/tokens";
import { issueLoginCodesAction } from "@/server/actions/admin";
import {
  deactivateMemberAction, deleteMemberAction, issueMemberCodeAction, reactivateMemberAction, saveMemberDetailsAction, setMemberRoleAction,
} from "@/server/actions/members";
import { applyImportAction } from "@/server/actions/settings/import-export";
import { adminResetTotpAction, resetTotpAction } from "@/server/actions/settings/totp-reset";
import { patchUser } from "@/server/scim/users";

const db = getDb();
const SLUG = "console-admin-protected";
let companyId = "";
let manager = "";
let admin = "";
let plain = "";

const form = (o: Record<string, string | File>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.append(k, v);
  return f;
};
const as = (userId: string): Viewer => ({ userId, companyId, companySlug: SLUG, name: "x", handle: null, role: "manager", epoch: 0, issuedAt: 0 });
const of = (userId: string, more: Record<string, string> = {}) => form({ slug: SLUG, userId, ...more });
const row = (id: string) => db.user.findFirstOrThrow({ where: { id, companyId } });
const REFUSED = { ok: false, error: expect.stringMatching(/IT console admin/) };

beforeAll(async () => {
  process.env.TENANT_MODE = "single";
  process.env.COMPANY_SLUG = SLUG;
  await db.company.deleteMany({ where: { slug: SLUG } });
  companyId = (await db.company.create({ data: { openedAt: new Date(), slug: SLUG, name: "Co", seedJson: toSeedJson(SEED) as object } })).id;
});
beforeEach(async () => {
  console_ = false;
  locale = "en";
  await db.user.deleteMany({ where: { companyId } });
  const mk = async (name: string, role: string, extra: object = {}) =>
    (await db.user.create({ data: { companyId, name, email: `${name.toLowerCase()}@protected.example`, role, totpSecretSealed: "sealed", totpEnabledAt: new Date(), ...extra } })).id;
  manager = await mk("Manager", "manager");
  admin = await mk("Admin", "manager", { isStackAdmin: true, loginCodeHash: hashLoginCode("their-code"), loginCodeAt: new Date() });
  plain = await mk("Plain", "manager");
  viewer = as(manager);
});
afterAll(async () => {
  await db.company.deleteMany({ where: { slug: SLUG } });
  await db.$disconnect();
});

describe("a company manager and a console admin", () => {
  it("cannot take over their sign-in: code, role, name and email, second factor and access stay as they were", async () => {
    const before = await row(admin);
    const audits = await db.auditEvent.count({ where: { companyId } });
    expect(await issueMemberCodeAction(null, of(admin))).toEqual(REFUSED);
    expect(await setMemberRoleAction(null, of(admin, { role: "member" }))).toEqual(REFUSED);
    expect(await saveMemberDetailsAction(null, of(admin, { name: "Admin", email: "mine@attacker.example" }))).toEqual(REFUSED);
    expect(await deactivateMemberAction(null, of(admin))).toEqual(REFUSED);
    expect(await resetTotpAction(SLUG, admin)).toEqual({ ok: false, error: "settings.memberConsoleAdmin" });
    expect(await row(admin)).toEqual(before);
    expect(await db.auditEvent.count({ where: { companyId } })).toBe(audits);
  });

  it("cannot do it while the admin is inactive either, and a comeback leaves no code that works", async () => {
    await db.user.update({ where: { id: admin, companyId }, data: { active: false } });
    expect(await issueMemberCodeAction(null, of(admin))).toEqual(REFUSED);
    expect(await setMemberRoleAction(null, of(admin, { role: "leader" }))).toEqual(REFUSED);
    expect(await resetTotpAction(SLUG, admin)).toMatchObject({ ok: false });
    expect((await reactivateMemberAction(null, of(admin))).ok).toBe(true);
    expect(await row(admin)).toMatchObject({ active: true, loginCodeHash: null, totpSecretSealed: "sealed" });
    expect(await issueMemberCodeAction(null, of(admin))).toEqual(REFUSED);
  });

  it("can delete a console admin who is inactive: that only takes access away", async () => {
    await db.user.update({ where: { id: admin, companyId }, data: { active: false } });
    expect((await deleteMemberAction(null, of(admin))).ok).toBe(true);
  });

  it("refuses the console admin's own new code in the settings too, in German as well", async () => {
    viewer = as(admin);
    locale = "de";
    expect(await issueMemberCodeAction(null, of(admin))).toEqual({ ok: false, error: expect.stringMatching(/IT-Konsole/) });
    expect((await row(admin)).loginCodeHash).toBe(hashLoginCode("their-code"));
  });

  it("still changes everyone else", async () => {
    expect((await issueMemberCodeAction(null, of(plain))).ok).toBe(true);
    expect((await resetTotpAction(SLUG, plain)).ok).toBe(true);
    expect((await setMemberRoleAction(null, of(plain, { role: "member" }))).ok).toBe(true);
    expect((await deactivateMemberAction(null, of(plain))).ok).toBe(true);
  });

  it("cannot change the role through the CSV import; the other fields may change", async () => {
    const csv = (role: string) => form({ members: new File([`name,email,department,app_role\nAda Admin,admin@protected.example,,${role}\n`], "members.csv", { type: "text/csv" }) });
    expect(await applyImportAction(SLUG, csv("member"))).toMatchObject({
      ok: false, errors: [{ file: "members", line: 2, column: "app_role", message: "settingsImport.errConsoleAdmin" }],
    });
    expect((await row(admin)).role).toBe("manager");
    expect((await applyImportAction(SLUG, csv(""))).ok).toBe(true);
    expect(await row(admin)).toMatchObject({ name: "Ada Admin", role: "manager" });
  });

  it("cannot change the email through SCIM; a leaver is still switched off", async () => {
    await db.externalIdentity.create({ data: { companyId, userId: admin, provider: "scim", issuer: "scim", subject: "ext-admin" } });
    const token = { id: "t", companyId, companySlug: SLUG, scopes: ["scim"] } as unknown as ResolvedToken;
    const ops = (path: string, value: unknown) => ({ schemas: ["urn:ietf:params:scim:api:messages:2.0:PatchOp"], Operations: [{ op: "replace", path, value }] });
    await expect(patchUser(token, admin, ops('emails[type eq "work"].value', "mine@attacker.example"))).rejects.toMatchObject({ status: 400, scimType: "mutability" });
    expect((await row(admin)).email).toBe("admin@protected.example");
    await patchUser(token, admin, ops("active", false));
    expect((await row(admin)).active).toBe(false);
  });
});

describe("the console and a console admin", () => {
  it("issues a new code and resets the second factor", async () => {
    console_ = true;
    const issued = await issueLoginCodesAction({}, of(admin));
    expect(issued.codes).toHaveLength(1);
    expect((await row(admin)).loginCodeHash).toBe(hashLoginCode(issued.codes![0].code));
    expect(await adminResetTotpAction({}, of(admin))).toEqual({ saved: true });
    expect((await row(admin)).totpEnabledAt).toBeNull();
  });
});
