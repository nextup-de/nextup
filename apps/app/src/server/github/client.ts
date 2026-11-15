// Reads one repository's pull requests, deployments and findings from GitHub as the company's App installation (plan DEV, D6, D12-D14).
// Server only. It never throws: the answer is ok, no-access (GitHub refused the App) or offline (it did not answer). Logs carry counts,
// statuses and timings, never a repository, a branch, a title or a token. Reads are bounded (100 calls, 4 at a time, 5 s a call,
// 15 s in all); a bound reached makes the section partial, an endpoint that refuses makes it unavailable, never an empty success.
import { createHash } from "node:crypto";
import type { Coverage, DevAnswer } from "@/features/github/types";
import { appJwt } from "./jwt";
import { deploymentsNeedingStatus, factsOf, keptPulls, pullsNeedingDetail, type RawRead } from "./facts";

export type GithubClientOptions = {
  /** Part of every cache key: one company never reuses another's token (D14). */
  companyId: string;
  /** Only tests change it. */
  baseUrl?: string;
  appId: string;
  installationId: string;
  privateKeyPem: string;
  fetch?: typeof fetch;
  /** The clock, in milliseconds. Tests inject it. */
  now?: () => number;
  /** Tests shorten the bounds. */
  limits?: Partial<typeof LIMITS>;
};

const LIMITS = { calls: 100, concurrency: 4, callMs: 5_000, totalMs: 15_000, listPages: 3, pullPages: 5, renewBeforeMs: 5 * 60_000 };
const DEFAULT_BASE = "https://api.github.com";
const NAME = /^[A-Za-z0-9_.-]{1,100}$/;
const DAY = 86_400_000;

// Installation tokens and running reads live in memory, per process (D6, D14).
type Token = { token: string; expiresAt: number };
const tokens = new Map<string, Token>();
const minting = new Map<string, Promise<Minted>>();
const reads = new Map<string, Promise<DevAnswer>>();

type Minted = { ok: true; token: Token } | { ok: false; kind: "no-access" | "offline" };
type Res =
  | { k: "ok"; json: unknown; next: string | null }
  | { k: "denied" | "unauth" | "offline" | "bound" };
type Page = { items: unknown[]; end: "complete" | "partial" | "denied" | "unauth" | "offline" };

const fingerprint = (pem: string) => createHash("sha256").update(pem).digest("hex").slice(0, 16);

export function githubClient(options: GithubClientOptions) {
  const base = (options.baseUrl ?? DEFAULT_BASE).replace(/\/+$/, "");
  const doFetch = options.fetch ?? fetch;
  const now = options.now ?? Date.now;
  const limits = { ...LIMITS, ...options.limits };
  const baseOrigin = new URL(base).origin;
  const fp = fingerprint(options.privateKeyPem);

  async function request(url: string, init: RequestInit, timeoutMs: number): Promise<Response | null> {
    try {
      // A redirect is never followed: the Authorization header must not leave the API host (D14).
      return await doFetch(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(Math.max(1, timeoutMs)) });
    } catch {
      return null;
    }
  }

  async function mint(key: string, name: string): Promise<Minted> {
    const jwt = appJwt({ appId: options.appId, privateKeyPem: options.privateKeyPem, now: Math.floor(now() / 1000) });
    const res = await request(`${base}/app/installations/${encodeURIComponent(options.installationId)}/access_tokens`, {
      method: "POST",
      headers: { Authorization: `Bearer ${jwt}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json" },
      // Restricted to the linked repository and to read-only permissions (D14).
      body: JSON.stringify({
        repositories: [name],
        permissions: { metadata: "read", pull_requests: "read", checks: "read", statuses: "read", deployments: "read", security_events: "read", vulnerability_alerts: "read" },
      }),
    }, limits.callMs);
    if (!res) return { ok: false, kind: "offline" };
    if (res.status === 201 || res.status === 200) {
      try {
        const body = (await res.json()) as { token?: unknown; expires_at?: unknown };
        const expiresAt = Date.parse(String(body.expires_at));
        if (typeof body.token === "string" && body.token && !Number.isNaN(expiresAt)) {
          const token = { token: body.token, expiresAt };
          tokens.set(key, token);
          return { ok: true, token };
        }
      } catch { /* an unreadable answer is not a token */ }
      return { ok: false, kind: "offline" };
    }
    console.warn(`[github] token answered ${res.status}`);
    return { ok: false, kind: res.status === 401 || res.status === 403 || res.status === 404 || res.status === 422 ? "no-access" : "offline" };
  }

  /** One minting at a time per credential: concurrent reads share it. */
  function tokenFor(key: string, name: string, fresh: boolean): Promise<Minted> {
    if (!fresh) {
      const have = tokens.get(key);
      if (have && now() < have.expiresAt - limits.renewBeforeMs) return Promise.resolve({ ok: true, token: have });
    }
    const running = minting.get(key);
    if (running) return running;
    const p = mint(key, name).finally(() => minting.delete(key));
    minting.set(key, p);
    return p;
  }

  async function read(owner: string, name: string, key: string): Promise<DevAnswer> {
    const started = Date.now();
    const repoPath = `/repos/${owner}/${name}`;
    let calls = 0;
    let active = 0;
    const queue: (() => void)[] = [];
    let used: Minted | null = null;
    let remint: Promise<Minted> | null = null;

    const acquire = () => new Promise<void>((go) => { if (active < limits.concurrency) { active++; go(); } else queue.push(() => { active++; go(); }); });
    const release = () => { active--; queue.shift()?.(); };
    const elapsed = () => Date.now() - started;

    const current = async (): Promise<Minted> => (used ??= await tokenFor(key, name, false));

    async function get(path: string, label: string): Promise<Res> {
      await acquire();
      try {
        for (let attempt = 0; attempt < 2; attempt++) {
          if (calls >= limits.calls || elapsed() >= limits.totalMs) return { k: "bound" };
          const minted = await current();
          if (!minted.ok) return { k: minted.kind === "no-access" ? "unauth" : "offline" };
          calls++;
          const res = await request(`${baseOrigin}${path}`, {
            headers: { Authorization: `Bearer ${minted.token.token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
          }, Math.min(limits.callMs, limits.totalMs - elapsed()));
          if (!res) { console.warn(`[github] ${label} failed`); return { k: "offline" }; }
          if (res.status === 401) {
            // The token was revoked: evict it, mint once more for the whole read, then give up (D14).
            if (attempt === 1) return { k: "unauth" };
            if (!remint) { if (tokens.get(key) === minted.token) tokens.delete(key); remint = tokenFor(key, name, true); }
            used = await remint;
            if (!used.ok) return { k: "unauth" };
            continue;
          }
          if (res.status >= 200 && res.status < 300) {
            try { return { k: "ok", json: await res.json(), next: nextLink(res.headers.get("link")) }; } catch { return { k: "offline" }; }
          }
          console.warn(`[github] ${label} answered ${res.status}`);
          const limited = res.headers.get("x-ratelimit-remaining") === "0" || res.headers.get("retry-after") !== null;
          if (res.status === 429 || res.status >= 300 && res.status < 400 || res.status >= 500 || (res.status === 403 && limited)) return { k: "offline" };
          return { k: "denied" };
        }
        return { k: "unauth" };
      } finally {
        release();
      }
    }

    /** Follows `next` links only on the API host, on the same path, never more than `maxPages`. */
    async function pages(path: string, label: string, pick: (json: unknown) => unknown[], maxPages: number, done?: (items: unknown[]) => boolean): Promise<Page> {
      const items: unknown[] = [];
      let url: string | null = path;
      for (let page = 0; url; page++) {
        if (page >= maxPages) return { items, end: "partial" };
        const res: Res = await get(url, label);
        if (res.k !== "ok") return { items, end: page === 0 ? (res.k === "bound" ? "partial" : res.k) : "partial" };
        const got = pick(res.json);
        items.push(...got);
        if (done?.(got)) return { items, end: "complete" };
        url = res.next ? sameOrigin(res.next, path) : null;
        if (res.next && !url) return { items, end: "partial" };
      }
      return { items, end: "complete" };
    }

    const sameOrigin = (next: string, firstPath: string): string | null => {
      try {
        const u = new URL(next);
        const first = new URL(firstPath, baseOrigin);
        return u.origin === baseOrigin && u.pathname === first.pathname ? u.pathname + u.search : null;
      } catch { return null; }
    };
    const list = (json: unknown) => (Array.isArray(json) ? json : []);
    const key2 = (k: string) => (json: unknown) => { const v = typeof json === "object" && json !== null ? (json as Record<string, unknown>)[k] : null; return Array.isArray(v) ? v : []; };
    const rank = (e: Page["end"]): Coverage => (e === "complete" ? "complete" : e === "partial" ? "partial" : "unavailable");

    const nowMs = now();
    const since = nowMs - 30 * DAY;
    const q = "per_page=100";
    const [pulls, deps, scanning, dependabot] = await Promise.all([
      pages(`${repoPath}/pulls?state=all&sort=updated&direction=desc&${q}`, "pulls", list, limits.pullPages,
        (got) => got.length > 0 && (() => { const last = got[got.length - 1] as { updated_at?: unknown }; const t = Date.parse(String(last?.updated_at)); return !Number.isNaN(t) && t < since; })()),
      pages(`${repoPath}/deployments?${q}`, "deployments", list, limits.listPages),
      pages(`${repoPath}/code-scanning/alerts?state=open&${q}`, "code-scanning", list, limits.listPages),
      pages(`${repoPath}/dependabot/alerts?state=open&${q}`, "dependabot", list, limits.listPages),
    ]);

    // The repository itself decides the answer: the pull request list is the first thing every App with access can read.
    if (pulls.end === "unauth" || pulls.end === "denied") return { state: "no-access" };
    if (pulls.end === "offline") return { state: "offline" };

    const raw: RawRead = {
      owner, name, nowMs,
      coverage: { pulls: rank(pulls.end), deployments: rank(deps.end), "code-scanning": rank(scanning.end), dependabot: rank(dependabot.end) },
      pulls: pulls.items, details: {}, deployments: deps.items, deploymentStatuses: {},
      codeScanning: scanning.items, dependabot: dependabot.items,
    };
    if (deps.end === "partial" && deps.items.length === 0) raw.coverage.deployments = "unavailable";

    // Details after the lists (D12): deployment statuses first, then each displayed pull request's reviews and checks.
    const heads = new Map(keptPulls(pulls.items, nowMs).map((p) => [Number((p as { number?: unknown }).number), String(((p as { head?: { sha?: unknown } }).head ?? {}).sha ?? "")]));
    const tasks: Promise<void>[] = [];
    for (const id of deploymentsNeedingStatus(deps.items, nowMs)) {
      tasks.push(pages(`${repoPath}/deployments/${encodeURIComponent(id)}/statuses?per_page=1`, "deployment status", list, 1).then((r) => {
        raw.deploymentStatuses[id] = r.end === "complete" || r.end === "partial" ? (r.items.length > 0 ? r.items : r.end === "complete" ? [] : null) : null;
      }));
    }
    for (const number of pullsNeedingDetail(pulls.items, nowMs)) {
      const sha = encodeURIComponent(heads.get(number) ?? "");
      const detail: NonNullable<RawRead["details"][number]> = { reviews: null, runs: null, statuses: null };
      raw.details[number] = detail;
      const ok = (p: Page) => (p.end === "complete" || (p.end === "partial" && p.items.length > 0) ? p.items : null);
      tasks.push(pages(`${repoPath}/pulls/${number}/reviews?${q}`, "reviews", list, 2).then((r) => { detail.reviews = ok(r); }));
      if (sha) {
        tasks.push(pages(`${repoPath}/commits/${sha}/check-runs?${q}`, "check runs", key2("check_runs"), 2).then((r) => { detail.runs = ok(r); }));
        tasks.push(pages(`${repoPath}/commits/${sha}/status?per_page=100`, "commit status", key2("statuses"), 1).then((r) => { detail.statuses = ok(r); }));
      }
    }
    await Promise.all(tasks);

    const facts = factsOf(raw);
    console.info(`[github] read: ${facts.pulls.length} pulls, ${facts.deployments.length} deployments, ${facts.findings.length} findings, ${calls} calls in ${Date.now() - started}ms`);
    return { state: "ok", facts };
  }

  return {
    /** Never throws. Reads of the same repository by the same credential at the same time share one answer (D14). */
    async repoFacts(owner: string, name: string): Promise<DevAnswer> {
      try {
        if (!NAME.test(owner) || !NAME.test(name) || owner === "." || name === "." || owner === ".." || name === "..") return { state: "no-access" };
        const key = [options.companyId, options.appId, options.installationId, fp, base, `${owner}/${name}`.toLowerCase()].join("\u0000");
        const running = reads.get(key);
        if (running) return await running;
        const p = read(owner, name, key).catch((): DevAnswer => ({ state: "offline" })).finally(() => reads.delete(key));
        reads.set(key, p);
        return await p;
      } catch {
        return { state: "offline" };
      }
    },
  };
}

/** The `next` URL of a Link header, if any. The caller checks that it stays on the API host. */
function nextLink(header: string | null): string | null {
  if (!header) return null;
  for (const part of header.split(",")) {
    const m = /<([^>]+)>\s*;\s*rel="next"/.exec(part);
    if (m) return m[1];
  }
  return null;
}
