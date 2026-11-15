import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DevAnswer } from "@/features/github/types";
import { startFakeGithub, type FakeGithub } from "../../fake-github/fake-github";

const realFetch = globalThis.fetch;
const world = vi.hoisted(() => ({
  viewer: null as null | { companyId: string; companySlug: string },
  projectIds: null as string[] | null,
  links: [] as { system: string; url: string; key: string; stepId: string | null; day: number }[],
  flags: { projectPages: true, github: true },
  connection: null as null | { on: boolean; hasKey: boolean; settings: { appId: number; installationId: number } | null; revision: string },
  key: null as string | null,
}));

vi.mock("@/features/auth/session", () => ({ getViewer: async () => world.viewer }));
vi.mock("@/lib/db/client", () => ({ hasDatabase: () => true }));
vi.mock("@/lib/db/companies", () => ({ loadSeed: async () => ({ seed: true }) }));
vi.mock("@/lib/db/viewer-log", () => ({
  loadLogFor: async () => ({ log: [], caseIds: world.projectIds ? [] : null, projectIds: world.projectIds }),
  seedForViewer: (seed: unknown) => seed,
}));
vi.mock("@/features/cases/reducer", () => ({ reduce: () => ({ projects: [{ id: "pj1", links: world.links }] }) }));
vi.mock("@/features/flags", () => ({ flagsFor: async () => world.flags }));
vi.mock("@/lib/db/github", () => ({ githubConnection: async () => world.connection, githubKey: async () => world.key }));

const { projectDevAction } = await import("@/server/actions/project-dev");

let fake: FakeGithub;
const link = (url: string) => ({ system: "github", url, key: "", stepId: null, day: 0 });
let n = 0; // the cache lives in the module: every test is its own company
const T0 = Date.UTC(2026, 10, 14, 12);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  fake = await startFakeGithub();
  fake.addPull({ number: 1, title: "Add export" });
  vi.stubGlobal("fetch", (url: unknown, init?: RequestInit) => realFetch(String(url).replace("https://api.github.com", fake.url), init));
  world.viewer = { companyId: `co-${++n}`, companySlug: "acme" };
  world.projectIds = null;
  world.links = [link("https://github.com/acme/app")];
  world.flags = { projectPages: true, github: true };
  world.connection = { on: true, hasKey: true, settings: { appId: Number(fake.appId), installationId: Number(fake.installationId) }, revision: "r1" };
  world.key = fake.privateKeyPem;
});
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  await fake.close();
});

const calls = () => fake.requests.length;

describe("DEV project dev", () => {
  it("DEV a person who may see the project gets the facts of its linked repository, and only plain facts", async () => {
    const a = await projectDevAction("pj1");
    expect(a.state).toBe("ok");
    if (a.state !== "ok") return;
    expect(a.facts.repository).toBe("acme/app");
    expect(a.facts.pulls.map((p) => p.title)).toEqual(["Add export"]);
    const json = JSON.stringify(a);
    expect(json).not.toMatch(/PRIVATE KEY|ghs_/);
    expect(json).not.toContain(fake.privateKeyPem.slice(40, 80));
    expect(Object.keys(a)).toEqual(["state", "facts"]);
  });

  it("DEV no session, a project the viewer may not see, no link, no connection and a flag off answer without any request to GitHub", async () => {
    world.viewer = null;
    expect(await projectDevAction("pj1")).toEqual({ state: "no-access" });
    world.viewer = { companyId: "co-denied", companySlug: "acme" };
    world.projectIds = ["other"];
    expect(await projectDevAction("pj1")).toEqual({ state: "no-access" });
    world.projectIds = null;
    expect(await projectDevAction("unknown-id-that-is-not-there".repeat(4))).toEqual({ state: "no-access" });
    world.links = [];
    expect(await projectDevAction("pj1")).toEqual({ state: "not-configured", reason: "repository" });
    world.links = [link("https://github.com/acme/app")];
    world.connection = null;
    expect(await projectDevAction("pj1")).toEqual({ state: "not-configured", reason: "connector" });
    world.connection = { on: false, hasKey: true, settings: { appId: 1, installationId: 2 }, revision: "r1" };
    expect(await projectDevAction("pj1")).toEqual({ state: "not-configured", reason: "connector" });
    world.connection = { on: true, hasKey: true, settings: { appId: 1, installationId: 2 }, revision: "r1" };
    world.key = null;
    expect(await projectDevAction("pj1")).toEqual({ state: "not-configured", reason: "connector" });
    world.key = fake.privateKeyPem;
    for (const flags of [{ projectPages: false, github: true }, { projectPages: true, github: false }]) {
      world.flags = flags;
      expect(await projectDevAction("pj1")).toEqual({ state: "not-configured", reason: "disabled" });
    }
    expect(calls()).toBe(0);
  });

  it("DEV a second read inside 60 seconds makes no request, one after 61 seconds does, and an error is never cached", async () => {
    expect((await projectDevAction("pj1")).state).toBe("ok");
    const first = calls();
    expect(first).toBeGreaterThan(0);
    vi.setSystemTime(T0 + 59_000);
    expect((await projectDevAction("pj1")).state).toBe("ok");
    expect(calls()).toBe(first);
    vi.setSystemTime(T0 + 61_000);
    expect((await projectDevAction("pj1")).state).toBe("ok");
    expect(calls()).toBeGreaterThan(first);

    // An error is not kept: the next read asks again.
    world.connection = { ...world.connection!, revision: "r2" };
    fake.inject429(50);
    expect(await projectDevAction("pj1")).toEqual({ state: "offline" });
    fake.inject429(0);
    expect((await projectDevAction("pj1")).state).toBe("ok");
  });

  it("DEV facts of a previous repository, key revision or connection are never served inside the TTL", async () => {
    expect((await projectDevAction("pj1")).state).toBe("ok");
    const first = calls();
    // Relinked to another repository the App cannot see: not the old facts.
    world.links = [link("https://github.com/acme/app"), link("https://github.com/acme/other")];
    expect(await projectDevAction("pj1")).toEqual({ state: "no-access" });
    // Back to the first one inside the TTL: its own entry answers.
    world.links = [link("https://github.com/acme/app")];
    const before = calls();
    expect((await projectDevAction("pj1")).state).toBe("ok");
    expect(calls()).toBe(before);
    // A rotated key (another revision) reads again; a disconnect reads nothing.
    world.connection = { ...world.connection!, revision: "r2" };
    expect((await projectDevAction("pj1")).state).toBe("ok");
    expect(calls()).toBeGreaterThan(before);
    const after = calls();
    world.connection = { ...world.connection!, on: false };
    expect(await projectDevAction("pj1")).toEqual({ state: "not-configured", reason: "connector" });
    expect(calls()).toBe(after);
    expect(first).toBeGreaterThan(0);
  });

  it("DEV a revoked App is no-access, and concurrent reads share one read", async () => {
    const [a, b] = await Promise.all([projectDevAction("pj1"), projectDevAction("pj1")]);
    expect(a).toBe(b);
    expect(fake.requests.filter((r) => r.path === "/repos/acme/app/pulls")).toHaveLength(1);
    world.connection = { ...world.connection!, revision: "r9" };
    fake.rotateKey(); // the App key was replaced and its tokens revoked: ours no longer signs in
    fake.revoke();
    const answer: DevAnswer = await projectDevAction("pj1");
    expect(answer).toEqual({ state: "no-access" });
  });
});
