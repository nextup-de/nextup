// A small fake of the GitHub REST API for one repository, for the Development tool's client tests (plan DEV, D11) and for local work
// (`node tests/fake-github/server.mjs --port 4020`). node:http only, no imports from src/; server.mjs runs this file with Node's type
// stripping, so it sticks to syntax that erases cleanly (no enums, no parameter properties).
//
// What it models: a GitHub App with a generated key pair (the JWT's RS256 signature, `iss` and expiry are verified), installation tokens
// with an expiry, and for one repository the pull requests (with reviews, check runs and commit statuses), deployments (with statuses),
// and code-scanning and Dependabot alerts, all paginated with `Link` headers like GitHub's. Failures: `inject429(n)`, `injectStatus(n)`,
// `dropConnection(n)`, `revoke()` (every token gets 401), `redirectNext(url)`, `hostileLink(url)`, and `denySection(...)`.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { createVerify, generateKeyPairSync } from "node:crypto";

export type FakePull = {
  number: number; title: string; author: string; branch: string; base: string; sha: string;
  draft: boolean; state: "open" | "closed"; createdAt: string; updatedAt: string; mergedAt: string | null;
  requestedReviewers: { id: number; login: string }[];
};
export type FakeReview = { id: number; userId: number; login: string; state: string; submittedAt: string };
export type FakeRun = { name: string; status: string; conclusion: string | null; startedAt: string; completedAt: string | null };
export type FakeStatus = { context: string; state: string; createdAt: string };
export type FakeDeployment = { id: number; environment: string; ref: string; createdAt: string };
export type FakeDeploymentStatus = { state: string; createdAt: string; targetUrl?: string };
export type FakeAlert = { number: number; severity: string; text: string };
export type Section = "pulls" | "deployments" | "code-scanning" | "dependabot";

export type FakeGithubOptions = {
  port?: number; owner?: string; name?: string; appId?: string; installationId?: string;
  /** The clock of the fake, in ms. A test that injects one into the client injects the same here. */
  now?: () => number;
  /** Token lifetime in seconds. */
  tokenSeconds?: number;
};

export async function startFakeGithub(options: FakeGithubOptions = {}) {
  const owner = options.owner ?? "acme";
  const name = options.name ?? "app";
  const appId = options.appId ?? "12345";
  const installationId = options.installationId ?? "777";
  const now = options.now ?? Date.now;
  const tokenSeconds = options.tokenSeconds ?? 3600;
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const privateKeyPem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  let acceptedKey = publicKey;

  const pulls: FakePull[] = [];
  const reviews = new Map<number, FakeReview[]>();
  const runs = new Map<string, FakeRun[]>();
  const statuses = new Map<string, FakeStatus[]>();
  const deployments: FakeDeployment[] = [];
  const deploymentStatuses = new Map<number, FakeDeploymentStatus[]>();
  const alerts: Record<"code-scanning" | "dependabot", FakeAlert[]> = { "code-scanning": [], dependabot: [] };
  const denied = new Map<Section, number>();
  const READ_ALL: Record<string, string> = { metadata: "read", pull_requests: "read", checks: "read", statuses: "read", deployments: "read", security_events: "read", vulnerability_alerts: "read" };
  let installationPermissions: Record<string, string> = { ...READ_ALL };
  let extraRepositories = 0;

  const valid = new Map<string, number>(); // token -> expiry ms
  let counter = 0;
  let repoVisible = true;
  let failures429 = 0;
  let failuresStatus: { n: number; status: number } = { n: 0, status: 500 };
  let drops = 0;
  let redirect: { n: number; to: string } = { n: 0, to: "" };
  let hostile: string | null = null;
  const requests: { method: string; path: string; query: string; authorization: string | null; body: string }[] = [];
  const mintBodies: unknown[] = [];
  let mints = 0;

  const json = (res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) => {
    res.writeHead(status, { "content-type": "application/json", ...headers });
    res.end(JSON.stringify(body));
  };

  function verifyJwt(token: string): string | null {
    const parts = token.split(".");
    if (parts.length !== 3) return "malformed";
    try {
      const ok = createVerify("RSA-SHA256").update(`${parts[0]}.${parts[1]}`).verify(acceptedKey, Buffer.from(parts[2], "base64url"));
      if (!ok) return "bad signature";
      const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
      const t = Math.floor(now() / 1000);
      if (String(claims.iss) !== appId) return "wrong iss";
      if (typeof claims.exp !== "number" || claims.exp <= t || claims.exp - t > 600) return "bad exp";
      if (typeof claims.iat !== "number" || claims.iat > t) return "bad iat";
      return null;
    } catch { return "unreadable"; }
  }

  /** The Link header of a page of `items`, GitHub's way: `page` and `per_page` in the query. */
  function paged(req: IncomingMessage, res: ServerResponse, url: URL, items: unknown[], wrap?: (page: unknown[], total: number) => unknown) {
    const perPage = Math.min(100, Math.max(1, Number(url.searchParams.get("per_page") ?? 30)));
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const slice = items.slice((page - 1) * perPage, page * perPage);
    const headers: Record<string, string> = {};
    if (page * perPage < items.length) {
      if (hostile) headers.link = `<${hostile}>; rel="next"`;
      else {
        const next = new URL(url.toString());
        next.searchParams.set("page", String(page + 1));
        headers.link = `<http://${req.headers.host}${next.pathname}${next.search}>; rel="next"`;
      }
    }
    json(res, 200, wrap ? wrap(slice, items.length) : slice, headers);
  }

  const user = (id: number, login: string) => ({ id, login });
  const pullJson = (p: FakePull) => ({
    number: p.number, title: p.title, user: user(p.number * 10, p.author), state: p.state, draft: p.draft,
    created_at: p.createdAt, updated_at: p.updatedAt, merged_at: p.mergedAt,
    head: { ref: p.branch, sha: p.sha }, base: { ref: p.base },
    requested_reviewers: p.requestedReviewers, html_url: `https://github.com/${owner}/${name}/pull/${p.number}`,
  });

  function handle(req: IncomingMessage, res: ServerResponse, body: string) {
    const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
    requests.push({ method: req.method ?? "GET", path: url.pathname, query: url.search, authorization: req.headers.authorization ?? null, body });
    if (drops > 0) { drops--; req.socket.destroy(); return; }
    if (failures429 > 0) { failures429--; return json(res, 429, { message: "rate limited" }, { "retry-after": "1" }); }
    if (failuresStatus.n > 0) { failuresStatus.n--; return json(res, failuresStatus.status, { message: "boom" }); }
    const auth = req.headers.authorization ?? "";
    const bearer = auth.startsWith("Bearer ") ? auth.slice(7) : "";

    // The App's own endpoints, signed with the App JWT.
    if (req.method === "GET" && (url.pathname === "/app" || /^\/app\/installations\/\d+$/.test(url.pathname))) {
      const bad = verifyJwt(bearer);
      if (bad) return json(res, 401, { message: bad });
      if (url.pathname === "/app") return json(res, 200, { id: Number(appId), slug: "fake-app", name: "Fake App" });
      if (url.pathname !== `/app/installations/${installationId}`) return json(res, 404, { message: "Not Found" });
      return json(res, 200, { id: Number(installationId), app_id: Number(appId), permissions: installationPermissions });
    }

    const mint = new RegExp(`^/app/installations/(\\d+)/access_tokens$`).exec(url.pathname);
    if (mint && req.method === "POST") {
      const bad = verifyJwt(bearer);
      if (bad) return json(res, 401, { message: bad });
      if (mint[1] !== installationId) return json(res, 404, { message: "Not Found" });
      let parsed: unknown = null;
      try { parsed = JSON.parse(body || "null"); } catch { /* recorded as null */ }
      mintBodies.push(parsed);
      mints++;
      const token = `ghs_fake${++counter}`;
      const expiresAt = now() + tokenSeconds * 1000;
      valid.set(token, expiresAt);
      return json(res, 201, { token, expires_at: new Date(expiresAt).toISOString(), permissions: installationPermissions });
    }

    const expiry = valid.get(bearer);
    if (expiry === undefined || expiry <= now()) return json(res, 401, { message: "Bad credentials" });
    if (req.method === "GET" && url.pathname === "/installation/repositories") {
      const names = repoVisible ? [`${owner}/${name}`] : [];
      return json(res, 200, { total_count: names.length + (repoVisible ? extraRepositories : 0), repositories: names.map((full_name) => ({ full_name })) });
    }
    const m = new RegExp(`^/repos/([^/]+)/([^/]+)(/.*)?$`).exec(url.pathname);
    if (!m || !repoVisible || m[1].toLowerCase() !== owner.toLowerCase() || m[2].toLowerCase() !== name.toLowerCase()) return json(res, 404, { message: "Not Found" });
    const rest = m[3] ?? "";
    const refuse = (section: Section) => {
      const code = denied.get(section);
      if (code) { json(res, code, { message: code === 403 ? "Resource not accessible by integration" : "Not Found" }); return true; }
      return false;
    };

    if (rest === "/pulls") {
      if (refuse("pulls")) return;
      if (redirect.n > 0) { redirect.n--; res.writeHead(302, { location: redirect.to }); return res.end(); }
      const state = url.searchParams.get("state") ?? "open";
      const list = pulls.filter((p) => state === "all" || p.state === state).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
      return paged(req, res, url, list.map(pullJson));
    }
    const review = /^\/pulls\/(\d+)\/reviews$/.exec(rest);
    if (review) return paged(req, res, url, (reviews.get(Number(review[1])) ?? []).map((r) => ({ id: r.id, user: user(r.userId, r.login), state: r.state, submitted_at: r.submittedAt })));
    const run = /^\/commits\/([^/]+)\/check-runs$/.exec(rest);
    if (run) return paged(req, res, url, (runs.get(run[1]) ?? []).map((r) => ({ name: r.name, status: r.status, conclusion: r.conclusion, started_at: r.startedAt, completed_at: r.completedAt })), (page, total) => ({ total_count: total, check_runs: page }));
    const status = /^\/commits\/([^/]+)\/status$/.exec(rest);
    if (status) {
      const list = (statuses.get(status[1]) ?? []).map((s) => ({ context: s.context, state: s.state, created_at: s.createdAt, updated_at: s.createdAt }));
      return paged(req, res, url, list, (page) => ({ state: "pending", statuses: page }));
    }
    if (rest === "/deployments") {
      if (refuse("deployments")) return;
      return paged(req, res, url, [...deployments].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).map((d) => ({ id: d.id, environment: d.environment, ref: d.ref, created_at: d.createdAt, url: `https://evil.example/${d.id}` })));
    }
    const dep = /^\/deployments\/(\d+)\/statuses$/.exec(rest);
    if (dep) {
      if (refuse("deployments")) return;
      const list = [...(deploymentStatuses.get(Number(dep[1])) ?? [])].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      return paged(req, res, url, list.map((s) => ({ state: s.state, created_at: s.createdAt, target_url: s.targetUrl ?? null })));
    }
    if (rest === "/code-scanning/alerts") {
      if (refuse("code-scanning")) return;
      return paged(req, res, url, alerts["code-scanning"].map((a) => ({ number: a.number, rule: { security_severity_level: a.severity, description: a.text }, html_url: `https://github.com/${owner}/${name}/security/code-scanning/${a.number}` })));
    }
    if (rest === "/dependabot/alerts") {
      if (refuse("dependabot")) return;
      return paged(req, res, url, alerts.dependabot.map((a) => ({ number: a.number, security_advisory: { severity: a.severity, summary: a.text }, html_url: `https://github.com/${owner}/${name}/security/dependabot/${a.number}` })));
    }
    json(res, 404, { message: "Not Found" });
  }

  const server: Server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => { body += c; });
    req.on("end", () => handle(req, res, body));
  });
  await new Promise<void>((ok) => server.listen(options.port ?? 0, "127.0.0.1", ok));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  const iso = (ms: number) => new Date(ms).toISOString();

  return {
    url: `http://127.0.0.1:${port}`, port, owner, name, appId, installationId, privateKeyPem, publicKey,
    requests, mintBodies,
    get mints() { return mints; },
    /** Seeding. */
    addPull(p: Partial<FakePull> & { number: number }): FakePull {
      const t = iso(now());
      const full: FakePull = { title: `Pull ${p.number}`, author: "ada", branch: `feat/${p.number}`, base: "main", sha: `sha${p.number}`, draft: false, state: "open", createdAt: t, updatedAt: t, mergedAt: null, requestedReviewers: [], ...p };
      pulls.push(full);
      return full;
    },
    addReview(pull: number, r: Partial<FakeReview> & { userId: number; login: string; state: string }) { const list = reviews.get(pull) ?? []; list.push({ id: list.length + 1, submittedAt: iso(now()), ...r }); reviews.set(pull, list); },
    addRun(sha: string, r: Partial<FakeRun> & { name: string }) { const list = runs.get(sha) ?? []; list.push({ status: "completed", conclusion: "success", startedAt: iso(now()), completedAt: iso(now()), ...r }); runs.set(sha, list); },
    addStatus(sha: string, s: Partial<FakeStatus> & { context: string; state: string }) { const list = statuses.get(sha) ?? []; list.push({ createdAt: iso(now()), ...s }); statuses.set(sha, list); },
    addDeployment(d: Partial<FakeDeployment> & { id: number; environment: string }) { deployments.push({ ref: "main", createdAt: iso(now()), ...d }); },
    addDeploymentStatus(id: number, s: Partial<FakeDeploymentStatus> & { state: string }) { const list = deploymentStatuses.get(id) ?? []; list.push({ createdAt: iso(now()), ...s }); deploymentStatuses.set(id, list); },
    addAlert(source: "code-scanning" | "dependabot", a: FakeAlert) { alerts[source].push(a); },
    /** Failures. */
    inject429(n: number) { failures429 = n; },
    injectStatus(n: number, status = 500) { failuresStatus = { n, status }; },
    dropConnection(n: number) { drops = n; },
    /** Every installation token stops working (401), as when the App is uninstalled or the token is revoked. */
    revoke() { valid.clear(); },
    /** The App's key is replaced: only a JWT signed with the new key is accepted. Returns the new private key. */
    rotateKey() {
      const next = generateKeyPairSync("rsa", { modulusLength: 2048 });
      acceptedKey = next.publicKey;
      return next.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    },
    /** The repository vanishes for the App (404 on every repository path). */
    hideRepository() { repoVisible = false; },
    denySection(section: Section, status: 403 | 404 = 403) { denied.set(section, status); },
    allowSection(section: Section) { denied.delete(section); },
    /** The first n pull request lists answer a redirect to `to`. */
    redirectNext(n: number, to: string) { redirect = { n, to }; },
    /** The `next` Link of every page points at `url` (another host or path). */
    hostileLink(url: string | null) { hostile = url; },
    /** What the installation holds (a test can give it write access) and how many more repositories it sees. */
    setInstallationPermissions(p: Record<string, string>) { installationPermissions = p; },
    setExtraRepositories(n: number) { extraRepositories = n; },
    state() { return { pulls: pulls.length, deployments: deployments.length, alerts: { "code-scanning": alerts["code-scanning"].length, dependabot: alerts.dependabot.length }, mints, requests: requests.length }; },
    close: () => new Promise<void>((ok) => { server.closeAllConnections?.(); server.close(() => ok()); }),
  };
}

export type FakeGithub = Awaited<ReturnType<typeof startFakeGithub>>;
