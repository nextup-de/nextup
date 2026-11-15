import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/features/auth/session";
import { newId, type CaseEventType, type EventPayload } from "@/features/cases/events";
import { integrationContext, seal, vaultKey } from "@/features/connectors/vault";
import { EMPTY_SEED } from "@/features/demo";
import { toSeedJson } from "@/features/demo/parse";
import { invalidateFlags } from "@/features/flags";
import { getDb } from "@/lib/db/client";
import { appendEventRow } from "@/lib/db/events";
import { GITHUB } from "@/lib/db/github";
import { saveIntegration, setIntegrationOn } from "@/lib/db/integrations";
import { startFakeGithub, type FakeGithub } from "../fake-github/fake-github";

let viewer: Viewer | null = null;
vi.mock("@/features/auth/session", () => ({ getViewer: vi.fn(async () => viewer) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { projectDevAction } = await import("@/server/actions/project-dev");

const realFetch = globalThis.fetch;
const db = getDb();
const VAULT = "cd".repeat(32);
const env = { ...process.env };
const PROJECT = "dev-access-pj";
const slugA = "dev-access-a";
const slugB = "dev-access-b";
let a = "";
let b = "";
let lead: Viewer;
let member: Viewer;
let outsider: Viewer;
let otherCompany: Viewer;
let fake: FakeGithub;

const person = async (companyId: string, slug: string, name: string): Promise<Viewer> => {
  const user = await db.user.create({ data: { companyId, name, email: `${name.toLowerCase()}@dev-access.example`, role: "member" } });
  return { userId: user.id, companyId, companySlug: slug, name, handle: null, role: "member", epoch: 0, issuedAt: 0 };
};
const setup = async (type: CaseEventType, targetId: string, payload: EventPayload) => {
  expect(await appendEventRow(a, { id: newId("setup"), day: 0, type, targetId, payload, actor: lead.name }, { actorUserId: lead.userId })).toMatchObject({ ok: true });
};
const connect = async (pem: string, on = true) => {
  await saveIntegration({ companyId: a, system: GITHUB, settings: { appId: Number(fake.appId), installationId: Number(fake.installationId) }, secretSealed: seal(pem, vaultKey()!, integrationContext(a, GITHUB)), updatedBy: "test" });
  await setIntegrationOn(a, GITHUB, on, "test");
  invalidateFlags();
};
const link = (repo: string) => setup("project.linked", PROJECT, { system: "github", url: `https://github.com/${repo}` });

beforeAll(async () => {
  process.env.CONNECTOR_VAULT_KEY = VAULT;
  await db.company.deleteMany({ where: { slug: { in: [slugA, slugB] } } });
  a = (await db.company.create({ data: { slug: slugA, name: "A", stage: "sandbox", seedJson: toSeedJson(EMPTY_SEED) as object } })).id;
  b = (await db.company.create({ data: { slug: slugB, name: "B", stage: "sandbox", seedJson: toSeedJson(EMPTY_SEED) as object } })).id;
  lead = await person(a, slugA, "Lead");
  member = await person(a, slugA, "Member");
  outsider = await person(a, slugA, "Outsider");
  otherCompany = await person(b, slugB, "Other");
  // A project from a private idea: only its author and the people who joined it may read it.
  await setup("case.raised", "dev-access-src", { kind: "idea", title: "Ship it", body: "Because", routeId: null, visibility: "private" });
  await setup("case.decided", "dev-access-src", { answer: "yes", projectId: PROJECT, title: "Ship it", lead: lead.name, leadUserId: lead.userId });
  await setup("project.member", PROJECT, { userId: member.userId, name: member.name, on: true });
  await link("acme/app");
});

beforeEach(async () => {
  viewer = member;
  fake = await startFakeGithub();
  fake.addPull({ number: 1, title: "Add export" });
  vi.stubGlobal("fetch", (url: unknown, init?: RequestInit) => realFetch(String(url).replace("https://api.github.com", fake.url), init));
  await db.featureFlag.deleteMany({ where: { companyId: a } });
  await connect(fake.privateKeyPem);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  await fake.close();
  await db.integration.deleteMany({ where: { companyId: a } });
});
afterAll(async () => {
  viewer = null;
  for (const k of ["CONNECTOR_VAULT_KEY"]) { if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k]; }
  await db.company.deleteMany({ where: { slug: { in: [slugA, slugB] } } });
  await db.$disconnect();
});

const calls = () => fake.requests.length;

describe("DEV access", () => {
  it("DEV a member reads the facts through the company's App", async () => {
    const answer = await projectDevAction(PROJECT);
    expect(answer.state).toBe("ok");
    expect(JSON.stringify(answer)).not.toMatch(/PRIVATE KEY|ghs_/);
  });

  it("DEV a restricted viewer, a viewer of another company and no session get no-access, and nothing leaves for GitHub", async () => {
    // Warm the cache first: a denied read must not be served from it.
    expect((await projectDevAction(PROJECT)).state).toBe("ok");
    const before = calls();
    for (const who of [outsider, otherCompany, null]) {
      viewer = who;
      expect(await projectDevAction(PROJECT)).toEqual({ state: "no-access" });
    }
    expect(calls()).toBe(before);
  });

  it("DEV with a flag off the direct action reads nothing, even with a warm cache", async () => {
    expect((await projectDevAction(PROJECT)).state).toBe("ok");
    const before = calls();
    for (const key of ["github", "projectPages"]) {
      await db.featureFlag.upsert({ where: { companyId_key: { companyId: a, key } }, create: { companyId: a, key, enabled: false, updatedAt: new Date() }, update: { enabled: false } });
      invalidateFlags();
      expect(await projectDevAction(PROJECT)).toEqual({ state: "not-configured", reason: "disabled" });
      await db.featureFlag.deleteMany({ where: { companyId: a } });
    }
    invalidateFlags();
    expect(calls()).toBe(before);
  });

  it("DEV a disconnect or a switch-off inside the TTL stops the reads at once", async () => {
    expect((await projectDevAction(PROJECT)).state).toBe("ok");
    const before = calls();
    await setIntegrationOn(a, GITHUB, false, "test");
    invalidateFlags();
    expect(await projectDevAction(PROJECT)).toMatchObject({ state: "not-configured" });
    await saveIntegration({ companyId: a, system: GITHUB, settings: { appId: Number(fake.appId), installationId: Number(fake.installationId) }, secretSealed: null, updatedBy: "test" });
    await setIntegrationOn(a, GITHUB, true, "test");
    invalidateFlags();
    // The github flag follows the connection: without a key it is off.
    expect(await projectDevAction(PROJECT)).toMatchObject({ state: "not-configured" });
    expect(calls()).toBe(before);
  });

  it("DEV a rotated key inside the TTL reads again with the new key, and the old key is not used", async () => {
    expect((await projectDevAction(PROJECT)).state).toBe("ok");
    const before = calls();
    const next = fake.rotateKey();
    fake.revoke();
    await connect(next);
    expect((await projectDevAction(PROJECT)).state).toBe("ok");
    expect(calls()).toBeGreaterThan(before);
  });

  it("DEV a relink inside the TTL does not serve the previous repository's facts", async () => {
    expect((await projectDevAction(PROJECT)).state).toBe("ok");
    await link("acme/other"); // the App cannot see it
    expect(await projectDevAction(PROJECT)).toEqual({ state: "no-access" });
    await link("acme/app");
    expect((await projectDevAction(PROJECT)).state).toBe("ok");
  });
});
