import { generateKeyPairSync } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_COOKIE, signAdmin } from "@/features/auth/cookie";
import { integrationContext, open, seal, vaultKey } from "@/features/connectors/vault";
import { getDb } from "@/lib/db/client";
import { startFakeGithub, type FakeGithub } from "../fake-github/fake-github";

const SECRET = "dev-connector-test-secret-0123456789";
let cookie: string | undefined;
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: (n: string) => (n === ADMIN_COOKIE && cookie ? { value: cookie } : undefined), set: () => {}, delete: () => {} }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const actions = await import("@/server/actions/console-github");
const { githubConnected, githubConnection, githubKey, GITHUB } = await import("@/lib/db/github");
const { getIntegration } = await import("@/lib/db/integrations");
const { flagsFor, invalidateFlags } = await import("@/features/flags");
const { testGithub } = await import("@/server/github/connect");

const realFetch = globalThis.fetch;
const db = getDb();
const SLUG = "dev-a";
const VAULT = "ab".repeat(32);
const env = { ...process.env };
const exp = () => Math.floor(Date.now() / 1000) + 3600;
const pems = () => {
  const k = generateKeyPairSync("rsa", { modulusLength: 2048 });
  return k.privateKey.export({ type: "pkcs1", format: "pem" }).toString();
};
const PEM = pems().trim();
let a = "";
let b = "";

beforeEach(async () => {
  process.env.AUTH_SECRET = SECRET;
  process.env.TENANT_MODE = "single";
  process.env.COMPANY_SLUG = SLUG;
  process.env.CONNECTOR_VAULT_KEY = VAULT;
  process.env.BREAK_GLASS_DIR = "/nonexistent-break-glass";
  cookie = signAdmin(exp(), SECRET, "Kim", false, "stack-admin");
  await db.company.deleteMany({});
  a = (await db.company.create({ data: { slug: SLUG, name: "A", stage: "sandbox", seedJson: {} } })).id;
  b = (await db.company.create({ data: { slug: "dev-b", name: "B", stage: "sandbox", seedJson: {} } })).id;
  invalidateFlags();
});
afterEach(() => {
  vi.unstubAllGlobals();
  for (const k of ["AUTH_SECRET", "TENANT_MODE", "COMPANY_SLUG", "CONNECTOR_VAULT_KEY", "BREAK_GLASS_DIR"]) {
    if (env[k] === undefined) delete process.env[k];
    else process.env[k] = env[k];
  }
});
afterAll(async () => {
  await db.company.deleteMany({});
  await db.$disconnect();
});

const form = (over: Record<string, string> = {}) => ({ appId: "12345", installationId: "777", privateKey: PEM, ...over });
const sealed = async (companyId: string) => (await db.integration.findUnique({ where: { companyId_system: { companyId, system: GITHUB } } }))?.secretSealed ?? null;
const audit = (companyId: string) => db.auditEvent.findMany({ where: { companyId, action: { startsWith: "audit.connector" } } });

describe("DEV connector", () => {
  it("DEV save seals the key: it is not the PEM, opens only with its own company's context, and no reader returns it", async () => {
    expect(await actions.saveConsoleGithub(form())).toEqual({ ok: true });
    const s = (await sealed(a))!;
    expect(s).not.toContain("PRIVATE KEY");
    expect(s).not.toContain(PEM.split("\n")[1]);
    const key = vaultKey()!;
    expect(open(s, key, integrationContext(a, GITHUB))).toBe(PEM);
    expect(open(s, key, integrationContext(b, GITHUB))).toBeNull();
    expect(await githubKey(a)).toBe(PEM);
    expect(await githubKey(b)).toBeNull();
    const everything = JSON.stringify([await githubConnection(a), await getIntegration(a, GITHUB), await audit(a)]);
    expect(everything).not.toContain("PRIVATE KEY");
    expect(everything).not.toContain(PEM.split("\n")[1]);
    expect(await githubConnection(a)).toMatchObject({ settings: { appId: 12345, installationId: 777 }, on: false, hasKey: true });
  });

  it("DEV another company's sealed key does not open for this company, and its settings are not read", async () => {
    await actions.saveConsoleGithub(form());
    // Company B's row holds A's sealed key (copied by mistake or by an attacker with database access): it does not open for B.
    await db.integration.create({ data: { companyId: b, system: GITHUB, on: true, settings: { appId: 12345, installationId: 777 }, secretSealed: await sealed(a) } });
    expect(await githubKey(b)).toBeNull();
    expect(await githubConnection(b)).toMatchObject({ hasKey: true });
    expect((await githubConnection(a))!.revision).not.toBe((await githubConnection(b))!.revision);
    // The console acts on the signed-in company only: nothing a form says reaches B.
    await actions.setConsoleGithubOn(true);
    expect((await githubConnection(b))!.on).toBe(true); // untouched: it was created on
    await actions.disconnectConsoleGithub();
    expect((await githubConnection(b))!.hasKey).toBe(true);
  });

  it("DEV a caller without console write rights is refused and nothing is written", async () => {
    cookie = undefined;
    const before = await db.auditEvent.count({ where: { companyId: a } });
    for (const answer of [await actions.saveConsoleGithub(form()), await actions.setConsoleGithubOn(true), await actions.disconnectConsoleGithub()]) {
      expect(answer).toEqual({ ok: false, code: "not-allowed" });
    }
    expect(await actions.testConsoleGithub(form())).toMatchObject({ ok: false, code: "not-allowed" });
    expect(await db.integration.count({ where: { companyId: a } })).toBe(0);
    expect(await db.auditEvent.count({ where: { companyId: a } })).toBe(before);
  });

  it("DEV a missing vault key says no-vault and saves nothing", async () => {
    delete process.env.CONNECTOR_VAULT_KEY;
    expect(await actions.saveConsoleGithub(form())).toEqual({ ok: false, code: "no-vault" });
    expect(await db.integration.count({ where: { companyId: a } })).toBe(0);
  });

  it("DEV a key that is not a usable RSA key is refused: text, a short key, an elliptic one", async () => {
    const ec = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const short = generateKeyPairSync("rsa", { modulusLength: 1024 }).privateKey.export({ type: "pkcs1", format: "pem" }).toString();
    const broken = "-----BEGIN RSA PRIVATE KEY-----\nbm90IGEga2V5\n-----END RSA PRIVATE KEY-----";
    for (const privateKey of [ec, short, broken, "hello"]) {
      const r = await actions.saveConsoleGithub(form({ privateKey }));
      expect(r).toMatchObject({ ok: false, code: "invalid" });
      expect(JSON.stringify(r)).not.toMatch(/[A-Za-z0-9+/]{40,}/); // no key material in the answer
    }
    expect(await db.integration.count({ where: { companyId: a } })).toBe(0);
  });

  it("DEV the audit row exists and names no key", async () => {
    await actions.saveConsoleGithub(form());
    const rows = await audit(a);
    expect(rows).toHaveLength(1);
    expect(rows[0].action).toBe("audit.connector.saved");
    const text = JSON.stringify(rows[0]);
    expect(text).toContain("privateKey");
    expect(text).not.toMatch(/PRIVATE KEY|v1\./);
    expect(rows[0].changes).toMatchObject({ privateKey: { before: null, after: "set" }, appId: { before: null, after: 12345 } });
  });

  it("DEV rotation: an empty key keeps the saved one for the same App, another App needs its own key", async () => {
    await actions.saveConsoleGithub(form());
    const first = await sealed(a);
    expect(await actions.saveConsoleGithub(form({ installationId: "888", privateKey: "" }))).toEqual({ ok: true });
    expect(await sealed(a)).toBe(first);
    expect((await githubConnection(a))!.settings).toEqual({ appId: 12345, installationId: 888 });
    expect(await actions.saveConsoleGithub(form({ appId: "999", privateKey: "" }))).toMatchObject({ ok: false, code: "no-token" });
    expect((await githubConnection(a))!.settings!.appId).toBe(12345);
    const next = pems().trim();
    expect(await actions.saveConsoleGithub(form({ appId: "999", privateKey: next }))).toEqual({ ok: true });
    expect(await githubKey(a)).toBe(next);
    expect(await sealed(a)).not.toBe(first);
    // The first time there is nothing to keep.
    await db.integration.deleteMany({ where: { companyId: a } });
    expect(await actions.saveConsoleGithub(form({ privateKey: "" }))).toMatchObject({ ok: false, code: "no-token" });
  });

  it("DEV flagsFor: github is off before the connection, on after save and on, off after off and after disconnect", async () => {
    const github = async () => { invalidateFlags(SLUG); return (await flagsFor(SLUG)).github; };
    expect(await github()).toBe(false);
    await actions.saveConsoleGithub(form());
    expect(await github()).toBe(false); // saved, not on
    expect(await actions.setConsoleGithubOn(true)).toEqual({ ok: true });
    expect(await github()).toBe(true);
    expect(await githubConnected(a)).toBe(true);
    await actions.setConsoleGithubOn(false);
    expect(await github()).toBe(false);
    await actions.setConsoleGithubOn(true);
    expect(await github()).toBe(true);
    expect(await actions.disconnectConsoleGithub()).toEqual({ ok: true });
    expect(await github()).toBe(false);
    expect(await githubKey(a)).toBeNull();
    expect(await githubConnection(a)).toMatchObject({ on: false, hasKey: false, settings: { appId: 12345 } });
    expect(await actions.setConsoleGithubOn(true)).toMatchObject({ ok: false, code: "not-configured" });
    // A connection that is on but lost its key, or never had settings, does not turn the flag on.
    await db.integration.update({ where: { companyId_system: { companyId: a, system: GITHUB } }, data: { on: true } });
    expect(await githubConnected(a)).toBe(false);
  });

  describe("against the fake GitHub", () => {
    let fake: FakeGithub | null = null;
    const via = (f: FakeGithub): typeof fetch => (url, init) => realFetch(String(url).replace("https://api.github.com", f.url), init);
    afterEach(async () => { await fake?.close(); fake = null; });

    it("DEV testGithub signs in as the App, finds the installation and counts the repositories", async () => {
      fake = await startFakeGithub();
      fake.setExtraRepositories(2);
      const r = await testGithub({ appId: Number(fake.appId), installationId: Number(fake.installationId) }, fake.privateKeyPem, via(fake));
      expect(r.ok).toBe(true);
      if (r.ok) expect(r).toMatchObject({ app: { slug: "fake-app" }, repositories: 3 });
      expect(r.checks.map((c) => c.id)).toEqual(["auth", "installation", "permissions", "repositories"]);
      expect(JSON.stringify(r)).not.toMatch(/PRIVATE KEY|ghs_/);
      expect(fake.mintBodies[0]).toMatchObject({ permissions: { pull_requests: "read" } });
    });

    it("DEV testGithub with a wrong key, a wrong App id, a missing installation or a write permission is a failed check", async () => {
      fake = await startFakeGithub();
      const s = { appId: Number(fake.appId), installationId: Number(fake.installationId) };
      const wrong = await testGithub(s, pems(), via(fake));
      expect(wrong.ok).toBe(false);
      expect(wrong.checks.find((c) => c.id === "auth")).toMatchObject({ ok: false });
      expect((await testGithub({ ...s, appId: 1 }, fake.privateKeyPem, via(fake))).ok).toBe(false);
      const noInstall = await testGithub({ ...s, installationId: 5 }, fake.privateKeyPem, via(fake));
      expect(noInstall.checks.find((c) => c.id === "installation")).toMatchObject({ ok: false });
      fake.setInstallationPermissions({ metadata: "read", contents: "write" });
      const write = await testGithub(s, fake.privateKeyPem, via(fake));
      expect(write.ok).toBe(false);
      expect(write.checks.find((c) => c.id === "permissions")?.detail).toContain("contents");
      expect(await testGithub(s, "not a key", via(fake))).toMatchObject({ ok: false });
      fake.setInstallationPermissions({ metadata: "read" });
      fake.hideRepository();
      expect((await testGithub(s, fake.privateKeyPem, via(fake))).ok).toBe(false); // an App that sees nothing
    });

    it("DEV testConsoleGithub uses the typed key or this company's saved key, and never returns it", async () => {
      fake = await startFakeGithub();
      vi.stubGlobal("fetch", via(fake));
      const typed = { appId: fake.appId, installationId: fake.installationId, privateKey: fake.privateKeyPem };
      const r1 = await actions.testConsoleGithub(typed);
      expect(r1).toMatchObject({ ok: true, repositories: 1, app: { slug: "fake-app" } });
      expect(JSON.stringify(r1)).not.toMatch(/PRIVATE KEY/);
      expect(await actions.testConsoleGithub({ ...typed, privateKey: "" })).toMatchObject({ ok: false, code: "no-token" });
      await db.integration.create({ data: { companyId: b, system: GITHUB, settings: { appId: 1, installationId: 1 }, secretSealed: seal(PEM, vaultKey()!, integrationContext(b, GITHUB)) } });
      expect(await actions.testConsoleGithub({ ...typed, privateKey: "" })).toMatchObject({ ok: false, code: "no-token" }); // B's key is not A's
      expect(await actions.saveConsoleGithub(typed)).toEqual({ ok: true });
      expect(await actions.testConsoleGithub({ ...typed, privateKey: "" })).toMatchObject({ ok: true, repositories: 1 });
    });
  });
});
