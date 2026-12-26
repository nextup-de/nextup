// What the forms of the IT console, Settings > Members and the dev panel refuse, and in which order: every row breaks one
// thing more than the row below it, and the first broken thing is the one that is named. The last row gets through.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/features/auth/session";
import { toSeedJson } from "@/features/company/parse";
import { SEED } from "@/features/demo/seed";
import { translate, type MessageKey } from "@/i18n";

let viewer: Viewer | null = null;
let signedIn = false;
let writeRefusal: string | null = null;
vi.mock("@/features/auth/session", () => ({ getViewerFor: vi.fn(async (slug: string) => (viewer && viewer.companySlug === slug ? viewer : null)) }));
vi.mock("@/server/admin-auth", () => ({ isAdmin: vi.fn(async () => signedIn), noteAdminSignOut: vi.fn() }));
vi.mock("@/server/console-write", () => ({ consoleWriteRefusal: vi.fn(async () => writeRefusal) }));
vi.mock("@/server/audit/record", async (actual) => ({
  ...(await actual<typeof import("@/server/audit/record")>()),
  consoleActor: vi.fn(async () => ({ kind: "console", userId: null })),
}));
vi.mock("@/server/issue-session", () => ({ issueSession: vi.fn(async () => {}) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/i18n/server", async (orig) => ({ ...(await orig<typeof import("@/i18n/server")>()), getLocale: vi.fn(async () => "en") }));

import { getDb } from "@/lib/db/client";
import { issueLoginCodesAction, setEntraTenantAction, setStackAdminAction } from "@/server/actions/admin";
import { deleteAddedAction, resetCompanyAction, switchUserAction } from "@/server/actions/events";
import { deactivateMemberAction, deleteMemberAction, issueMemberCodeAction, reactivateMemberAction, setMemberRoleAction } from "@/server/actions/members";

const db = getDb();
const SLUG = "action-guards";
const SUPPORT = "Support access is read-only.";
const say = (key: MessageKey, params?: Record<string, string>) => translate("en", key, params);
const ids: Record<string, string> = {};
let companyId = "";

const form = (fields: Record<string, string | File>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  return f;
};
const file = new File(["x"], "x.txt");
const as = (who: string, role: Viewer["role"]) => (viewer = { userId: ids[who], companyId, companySlug: SLUG, name: who, handle: null, role, epoch: 0, issuedAt: 0 });

beforeAll(() => {
  process.env.TENANT_MODE = "single";
  process.env.COMPANY_SLUG = SLUG;
});
beforeEach(async () => {
  viewer = null;
  signedIn = false;
  writeRefusal = SUPPORT;
  await db.company.deleteMany({ where: { slug: SLUG } });
  companyId = (await db.company.create({ data: { openedAt: new Date(), slug: SLUG, name: "Guards", stage: "pilot", seedJson: toSeedJson(SEED) as object } })).id;
  for (const [name, role, active] of [["Mia", "manager", true], ["Max", "member", true], ["Ina", "member", false]] as const) {
    ids[name] = (await db.user.create({ data: { companyId, name, email: `${name.toLowerCase()}@guards.example`, role, active } })).id;
  }
});
afterAll(async () => {
  await db.company.deleteMany({ where: { slug: SLUG } });
  await db.$disconnect();
});

describe("the forms of the console", () => {
  it.each([
    ["login codes", issueLoginCodesAction, "No such person in this company."],
    ["stack admins", setStackAdminAction, "No such person in this company."],
    ["the Entra tenant", setEntraTenantAction, "No such company."],
  ])("%s: input, session, support, then the company", async (_name, action, badInput) => {
    const strange = { slug: "another-company", userId: "nobody" };
    expect(await action({}, form({ slug: file }))).toEqual({ error: badInput });
    expect(await action({}, form(strange))).toEqual({ error: "Not signed in to the admin area." });
    signedIn = true;
    expect(await action({}, form(strange))).toEqual({ error: SUPPORT });
    writeRefusal = null;
    expect(await action({}, form(strange))).toEqual({ error: "No such company." });
    expect((await action({}, form({ slug: SLUG, userId: ids.Max }))).error).toBeUndefined();
  });
});

describe("a manager's forms about a person", () => {
  const of = (who: string, more: Record<string, string> = {}) => form({ slug: SLUG, userId: ids[who] ?? "nobody", ...more });

  it.each([
    ["issue a code", issueMemberCodeAction], ["change the role", setMemberRoleAction], ["deactivate", deactivateMemberAction],
    ["reactivate", reactivateMemberAction], ["delete", deleteMemberAction],
  ])("%s: input, then a manager by the database", async (_name, action) => {
    expect(await action(null, form({ slug: SLUG, userId: file }))).toEqual({ ok: false, error: say("errors.badInput") });
    expect(await action(null, of("nobody"))).toEqual({ ok: false, error: say("settings.memberForbidden") });
    as("Max", "manager"); // the cookie still says manager, the database does not
    expect(await action(null, of("nobody"))).toEqual({ ok: false, error: say("settings.memberForbidden") });
  });

  it.each([
    ["deactivate", deactivateMemberAction, "settings.memberSelfDeactivate", ["Ina", "settings.memberInactiveAlready"], "Max"],
    ["delete", deleteMemberAction, "settings.memberSelfDelete", ["Max", "settings.memberStillActive"], "Ina"],
  ] as const)("%s: not oneself, a person of the company, then their state", async (_name, action, self, [wrong, state], right) => {
    as("Mia", "manager");
    expect(await action(null, of("Mia"))).toEqual({ ok: false, error: say(self) });
    expect(await action(null, of("nobody"))).toEqual({ ok: false, error: say("settings.memberNoSuchPerson") });
    expect(await action(null, of(wrong))).toEqual({ ok: false, error: say(state, { name: wrong }) });
    expect((await action(null, of(right))).ok).toBe(true);
  });
});

describe("the dev panel", () => {
  it.each([
    ["reset", () => resetCompanyAction(SLUG), "cases.actionResetManager"],
    ["delete added cases", () => deleteAddedAction(SLUG, []), "cases.actionDeleteManager"],
  ] as const)("%s: a session, a manager, then a demo company", async (_name, act, onlyManager) => {
    expect(await act()).toEqual({ ok: false, error: say("cases.actionSessionExpired") });
    as("Max", "member");
    expect(await act()).toEqual({ ok: false, error: say(onlyManager) });
    as("Mia", "manager");
    expect(await act()).toEqual({ ok: false, error: say("cases.actionRealCompany") });
    await db.company.update({ where: { id: companyId }, data: { stage: "demo" } });
    expect(await act()).toEqual({ ok: true });
  });

  it("switch person: a session, a demo company, then somebody of it, for every role", async () => {
    expect(await switchUserAction(SLUG, "nobody")).toEqual({ ok: false, error: say("cases.actionSessionExpired") });
    as("Max", "member");
    expect(await switchUserAction(SLUG, "nobody")).toEqual({ ok: false, error: say("cases.actionSwitchDemoOnly") });
    await db.company.update({ where: { id: companyId }, data: { stage: "demo" } });
    expect(await switchUserAction(SLUG, "nobody")).toEqual({ ok: false, error: say("cases.actionNoPerson") });
    expect(await switchUserAction(SLUG, ids.Mia)).toEqual({ ok: true });
  });
});
