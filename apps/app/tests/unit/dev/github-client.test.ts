import { createVerify, generateKeyPairSync } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DevAnswer, DevFacts } from "@/features/github/types";
import { githubClient, type GithubClientOptions } from "@/server/github/client";
import { appJwt } from "@/server/github/jwt";
import { startFakeGithub, type FakeGithub } from "../../fake-github/fake-github";

const DAY = 86_400_000;
let clock = Date.UTC(2026, 10, 14, 12, 0, 0);
const now = () => clock;
const iso = (ms: number) => new Date(ms).toISOString();
const ago = (days: number) => iso(clock - days * DAY);

let fakes: FakeGithub[] = [];
let company = 0;
async function setup(over: Parameters<typeof startFakeGithub>[0] = {}) {
  const fake = await startFakeGithub({ now, ...over });
  fakes.push(fake);
  const id = `company-${++company}`;
  const client = (extra: Partial<GithubClientOptions> = {}) =>
    githubClient({ companyId: id, baseUrl: fake.url, appId: fake.appId, installationId: fake.installationId, privateKeyPem: fake.privateKeyPem, now, ...extra });
  return { fake, client, id };
}
afterEach(async () => {
  vi.restoreAllMocks();
  clock = Date.UTC(2026, 10, 14, 12, 0, 0);
  await Promise.all(fakes.map((f) => f.close()));
  fakes = [];
});

const ok = (a: DevAnswer): DevFacts => {
  if (a.state !== "ok") throw new Error(`expected ok, got ${a.state}`);
  return a.facts;
};

describe("DEV github client", () => {
  it("DEV the App JWT is RS256 with iss, iat and a 9-minute exp, signed with the key", () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const jwt = appJwt({ appId: "42", privateKeyPem: pem, now: 1_000_000 });
    const [h, p, s] = jwt.split(".");
    expect(JSON.parse(Buffer.from(h, "base64url").toString())).toEqual({ alg: "RS256", typ: "JWT" });
    expect(JSON.parse(Buffer.from(p, "base64url").toString())).toEqual({ iat: 1_000_000 - 60, exp: 1_000_000 + 540, iss: "42" });
    expect(createVerify("RSA-SHA256").update(`${h}.${p}`).verify(publicKey, Buffer.from(s, "base64url"))).toBe(true);
  });

  it("DEV the installation token is minted once, reused, renewed 5 minutes before it expires, and limited to the repository", async () => {
    const { fake, client } = await setup({ tokenSeconds: 3600 });
    const c = client();
    ok(await c.repoFacts(fake.owner, fake.name));
    ok(await c.repoFacts(fake.owner, fake.name));
    expect(fake.mints).toBe(1);
    expect(fake.mintBodies[0]).toMatchObject({ repositories: [fake.name], permissions: { pull_requests: "read", checks: "read", statuses: "read", deployments: "read" } });
    const reads = fake.requests.filter((r) => r.path.startsWith("/repos/"));
    expect(new Set(reads.map((r) => r.authorization)).size).toBe(1);
    clock += 3600_000 - 4 * 60_000; // inside the last 5 minutes
    ok(await c.repoFacts(fake.owner, fake.name));
    expect(fake.mints).toBe(2);
  });

  it("DEV the facts match what was seeded: failing check, one approval per user, a later comment keeps it, running and unknown checks", async () => {
    const { fake, client } = await setup();
    fake.addPull({ number: 1, title: "Failing", author: "ada", updatedAt: ago(1) });
    fake.addRun("sha1", { name: "ci", conclusion: "failure" });
    fake.addRun("sha1", { name: "lint", conclusion: "cancelled" });
    fake.addPull({ number: 2, title: "Reviewed", author: "grace", updatedAt: ago(2), requestedReviewers: [{ id: 30, login: "linus" }] });
    fake.addReview(2, { userId: 20, login: "ada", state: "APPROVED", submittedAt: ago(1.5) });
    fake.addReview(2, { userId: 20, login: "ada", state: "APPROVED", submittedAt: ago(1.4) });
    fake.addReview(2, { userId: 20, login: "ada", state: "COMMENTED", submittedAt: ago(1) });
    fake.addRun("sha2", { name: "ci", conclusion: "success" });
    fake.addRun("sha2", { name: "e2e", status: "in_progress", conclusion: null, completedAt: null });
    fake.addRun("sha2", { name: "odd", conclusion: "something-new" });
    fake.addStatus("sha2", { context: "deploy/preview", state: "success" });
    fake.addPull({ number: 3, title: "Draft", draft: true, updatedAt: ago(3) });
    fake.addPull({ number: 4, title: "Shipped", state: "closed", createdAt: ago(8), mergedAt: ago(5), updatedAt: ago(5) });
    fake.addPull({ number: 5, title: "Dropped", state: "closed", updatedAt: ago(6) });
    fake.addPull({ number: 6, title: "Old merge", state: "closed", createdAt: ago(60), mergedAt: ago(40), updatedAt: ago(40) });
    fake.addDeployment({ id: 1, environment: "production", ref: "main", createdAt: ago(2) });
    fake.addDeploymentStatus(1, { state: "in_progress", createdAt: ago(2) });
    fake.addDeploymentStatus(1, { state: "success", createdAt: ago(1.9), targetUrl: "https://evil.example/x" });
    fake.addDeployment({ id: 2, environment: "staging", ref: "feat/2", createdAt: ago(3) });
    fake.addDeploymentStatus(2, { state: "brand-new-state" });
    fake.addAlert("code-scanning", { number: 7, severity: "high", text: "XSS" });
    fake.addAlert("dependabot", { number: 7, severity: "weird", text: "Old lib" });

    const facts = ok(await client().repoFacts(fake.owner, fake.name));
    expect(facts.repository).toBe("acme/app");
    expect(facts.fetchedAt).toBe(iso(clock));
    expect(facts.coverage).toEqual({ pulls: "complete", deployments: "complete", "code-scanning": "complete", dependabot: "complete" });
    const by = (n: number) => facts.pulls.find((p) => p.number === n)!;
    expect(facts.pulls.map((p) => p.number).sort()).toEqual([1, 2, 3, 4]); // dropped and old merges are not in the window
    expect(by(1).state).toBe("failing");
    expect(by(1).checks.map((c) => [c.name, c.state])).toEqual(expect.arrayContaining([["ci", "failed"], ["lint", "failed"]]));
    expect(by(2).state).toBe("review");
    expect(by(2).approvals).toBe(1);
    expect(by(2).reviewers).toEqual(expect.arrayContaining([{ name: "ada", state: "approved" }, { name: "linus", state: "waiting" }]));
    expect(by(2).checks.map((c) => [c.name, c.state])).toEqual(expect.arrayContaining([["ci", "passed"], ["e2e", "running"], ["odd", "unknown"], ["deploy/preview", "passed"]]));
    expect(by(3).state).toBe("draft");
    expect(by(4).state).toBe("merged");
    expect(by(4).mergedAt).toBe(ago(5));
    const dep = (env: string) => facts.deployments.find((d) => d.environment === env)!;
    expect(dep("production").state).toBe("success");
    expect(dep("staging").state).toBe("unknown");
    expect(facts.findings.map((f) => [f.id, f.severity])).toEqual([["code-scanning:7", "high"], ["dependabot:7", "unknown"]]);
    // Links are built from the repository, never taken from an answer.
    expect(by(1).url).toBe("https://github.com/acme/app/pull/1");
    expect(facts.deployments.every((d) => d.url === "https://github.com/acme/app/deployments")).toBe(true);
    expect(facts.findings.every((f) => f.url.startsWith("https://github.com/acme/app/security/"))).toBe(true);
  });

  it("DEV more than 30 pulls and more than one page: the list is read in full, details only for the first 30", async () => {
    const { fake, client } = await setup();
    for (let n = 1; n <= 140; n++) fake.addPull({ number: n, updatedAt: iso(clock - n * 60_000) });
    const facts = ok(await client().repoFacts(fake.owner, fake.name));
    expect(facts.pulls).toHaveLength(100); // the tool's own bound on rows it holds
    expect(facts.coverage.pulls).toBe("complete");
    const pullPages = fake.requests.filter((r) => r.path === "/repos/acme/app/pulls");
    expect(pullPages.length).toBeGreaterThanOrEqual(2);
    expect(fake.requests.filter((r) => r.path.endsWith("/reviews"))).toHaveLength(30);
  });

  it("DEV more than 30 deployments are all read with their status; past the 100-call bound the section is partial, never exact", async () => {
    const a = await setup();
    for (let i = 1; i <= 40; i++) { a.fake.addDeployment({ id: i, environment: i % 2 ? "production" : "staging", createdAt: iso(clock - i * 60_000) }); a.fake.addDeploymentStatus(i, { state: "success" }); }
    const small = ok(await a.client().repoFacts(a.fake.owner, a.fake.name));
    expect(small.deployments).toHaveLength(40);
    expect(small.coverage.deployments).toBe("complete");
    expect(a.fake.requests.filter((r) => /\/deployments\/\d+\/statuses$/.test(r.path))).toHaveLength(40);

    const b = await setup();
    for (let i = 1; i <= 150; i++) { b.fake.addDeployment({ id: i, environment: "production", createdAt: iso(clock - i * 60_000) }); b.fake.addDeploymentStatus(i, { state: "success" }); }
    const big = ok(await b.client().repoFacts(b.fake.owner, b.fake.name));
    expect(b.fake.requests.filter((r) => r.path.startsWith("/repos/")).length).toBeLessThanOrEqual(100);
    expect(big.coverage.deployments).toBe("partial");
    expect(big.deployments.some((d) => d.state === "unknown")).toBe(true);
  });

  it("DEV a missing security permission is unavailable, never an empty list; a missing deployment endpoint likewise", async () => {
    const { fake, client } = await setup();
    fake.addPull({ number: 1 });
    fake.denySection("code-scanning", 403);
    fake.denySection("dependabot", 404);
    fake.denySection("deployments", 404);
    const facts = ok(await client().repoFacts(fake.owner, fake.name));
    expect(facts.coverage).toEqual({ pulls: "complete", deployments: "unavailable", "code-scanning": "unavailable", dependabot: "unavailable" });
    expect(facts.findings).toEqual([]);
  });

  it("DEV a repository the App cannot see, and a refused App, answer no-access", async () => {
    const { fake, client } = await setup();
    fake.hideRepository();
    expect(await client().repoFacts(fake.owner, fake.name)).toEqual({ state: "no-access" });
    const other = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    expect(await client({ privateKeyPem: other, companyId: "other" }).repoFacts(fake.owner, fake.name)).toEqual({ state: "no-access" });
    expect(await client().repoFacts("bad/owner", "x")).toEqual({ state: "no-access" });
  });

  it("DEV a 429, a 5xx, a dropped connection and a timeout answer offline without throwing", async () => {
    const { fake, client } = await setup();
    fake.inject429(50);
    expect(await client().repoFacts(fake.owner, fake.name)).toEqual({ state: "offline" });
    fake.inject429(0);
    fake.injectStatus(50, 503);
    expect(await client({ companyId: "b" }).repoFacts(fake.owner, fake.name)).toEqual({ state: "offline" });
    fake.injectStatus(0);
    fake.dropConnection(50);
    expect(await client({ companyId: "c" }).repoFacts(fake.owner, fake.name)).toEqual({ state: "offline" });
    fake.dropConnection(0);
    const hang: typeof fetch = (_url, init) => new Promise((_ok, fail) => { init?.signal?.addEventListener("abort", () => fail(new Error("aborted"))); });
    expect(await client({ companyId: "d", fetch: hang, limits: { callMs: 30 } }).repoFacts(fake.owner, fake.name)).toEqual({ state: "offline" });
  });

  it("DEV a revoked token is evicted and minted again once; a second refusal is no-access", async () => {
    const { fake, client } = await setup();
    fake.addPull({ number: 1 });
    const c = client();
    ok(await c.repoFacts(fake.owner, fake.name));
    fake.revoke();
    ok(await c.repoFacts(fake.owner, fake.name));
    expect(fake.mints).toBe(2);
    // A token that is refused again after the remint gives up.
    const stubborn: typeof fetch = async (url, init) => {
      const res = await fetch(url, init);
      return String(url).includes("/pulls?") ? new Response("{}", { status: 401 }) : res;
    };
    expect(await client({ companyId: "x", fetch: stubborn }).repoFacts(fake.owner, fake.name)).toEqual({ state: "no-access" });
  });

  it("DEV a rotated key: the old key is refused, the new one reads, and the old token is not reused", async () => {
    const { fake, client, id } = await setup();
    fake.addPull({ number: 1 });
    ok(await client().repoFacts(fake.owner, fake.name));
    const next = fake.rotateKey();
    expect(await client().repoFacts(fake.owner, fake.name)).toMatchObject({ state: "ok" }); // same key, same cached token, still valid
    expect(await client({ privateKeyPem: next }).repoFacts(fake.owner, fake.name)).toMatchObject({ state: "ok" });
    expect(fake.mints).toBe(2); // the rotated key has its own cache entry
    fake.revoke();
    expect(await client({ companyId: id }).repoFacts(fake.owner, fake.name)).toEqual({ state: "no-access" }); // old key cannot mint any more
  });

  it("DEV concurrent reads of one repository share one token and one read", async () => {
    const { fake, client } = await setup();
    fake.addPull({ number: 1 });
    const c = client();
    const [a, b] = await Promise.all([c.repoFacts(fake.owner, fake.name), c.repoFacts(fake.owner, fake.name)]);
    expect(a).toBe(b);
    expect(fake.mints).toBe(1);
    expect(fake.requests.filter((r) => r.path === "/repos/acme/app/pulls")).toHaveLength(1);
  });

  it("DEV a hostile Link or redirect is never followed with the token", async () => {
    const { fake, client } = await setup();
    for (let n = 1; n <= 120; n++) fake.addPull({ number: n, updatedAt: iso(clock - n * 60_000) });
    const seen: string[] = [];
    const spy: typeof fetch = (url, init) => { seen.push(String(url)); return fetch(url, init); };
    fake.hostileLink("https://evil.example/repos/acme/app/pulls?page=2");
    const facts = ok(await client({ fetch: spy }).repoFacts(fake.owner, fake.name));
    expect(facts.coverage.pulls).toBe("partial");
    expect(seen.some((u) => u.includes("evil.example"))).toBe(false);
    fake.hostileLink(`${fake.url}/repos/other/repo/pulls?page=2`);
    expect(ok(await client({ fetch: spy, companyId: "y" }).repoFacts(fake.owner, fake.name)).coverage.pulls).toBe("partial");
    expect(seen.some((u) => u.includes("/repos/other/"))).toBe(false);
    fake.hostileLink(null);
    fake.redirectNext(5, "https://evil.example/steal");
    expect(await client({ fetch: spy, companyId: "z" }).repoFacts(fake.owner, fake.name)).toEqual({ state: "offline" });
    expect(seen.some((u) => u.includes("evil.example"))).toBe(false);
  });

  it("DEV logs carry no repository name and no token", async () => {
    const { fake, client } = await setup();
    fake.addPull({ number: 1, title: "Secret title", branch: "secret-branch" });
    const lines: string[] = [];
    for (const m of ["info", "warn", "error", "log"] as const) vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { lines.push(a.map(String).join(" ")); });
    ok(await client().repoFacts(fake.owner, fake.name));
    fake.denySection("dependabot", 403);
    await client({ companyId: "log2" }).repoFacts(fake.owner, fake.name);
    fake.hideRepository();
    await client({ companyId: "log3" }).repoFacts(fake.owner, fake.name);
    const text = lines.join("\n");
    expect(text).not.toMatch(/acme|app\b|ghs_|Secret title|secret-branch|BEGIN/);
    expect(lines.length).toBeGreaterThan(0);
  });
});
