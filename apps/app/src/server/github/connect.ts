// The console's "Test connection" for a GitHub App (plan DEV, D4): can this App id, installation id and private key sign in as the App,
// find the installation, hold read permissions only, mint a token and see repositories? One line per check with its reason, so the admin
// sees what to fix. Never throws, never returns or logs the key or a token. Not a "use server" module.
import { createPrivateKey } from "node:crypto";
import type { GithubSettings } from "@/features/github/settings";
import { appJwt } from "./jwt";

export type GithubCheck = { id: "key" | "auth" | "installation" | "permissions" | "repositories"; ok: boolean; label: string; detail: string };
export type GithubTestResult =
  | { ok: true; app: { name: string; slug: string }; repositories: number; checks: GithubCheck[] }
  | { ok: false; checks: GithubCheck[] };

const API = "https://api.github.com";
/** What NextUp asks the installation token for (D4): read only. */
const READ = { metadata: "read", pull_requests: "read", checks: "read", statuses: "read", deployments: "read", security_events: "read", vulnerability_alerts: "read" };

/** Null when it is a PEM RSA private key of at least 2048 bits that node can read; else why not (never the key itself). */
export function rsaKeyProblem(pem: string): string | null {
  try {
    const key = createPrivateKey(pem);
    if (key.asymmetricKeyType !== "rsa") return "The private key is not an RSA key. GitHub Apps sign with RSA.";
    if ((key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048) return "The private key is shorter than 2048 bits.";
    return null;
  } catch {
    return "The private key could not be read. Paste the whole .pem file the App gave you, unencrypted.";
  }
}

/** The first permission that is more than read, if any. */
const beyondRead = (permissions: unknown): string | null => {
  if (typeof permissions !== "object" || permissions === null) return null;
  for (const [name, level] of Object.entries(permissions as Record<string, unknown>)) if (level !== "read") return `${name}: ${String(level)}`;
  return null;
};

export async function testGithub(settings: GithubSettings, pem: string, doFetch: typeof fetch = fetch): Promise<GithubTestResult> {
  const checks: GithubCheck[] = [];
  const fail = (): GithubTestResult => ({ ok: false, checks });
  try {
    const problem = rsaKeyProblem(pem);
    if (problem) { checks.push({ id: "key", ok: false, label: "Private key", detail: problem }); return fail(); }

    const jwt = appJwt({ appId: String(settings.appId), privateKeyPem: pem, now: Math.floor(Date.now() / 1000) });
    const call = async (path: string, init: { method?: string; token: string; body?: unknown }) => {
      const res = await doFetch(API + path, {
        method: init.method ?? "GET", redirect: "manual", signal: AbortSignal.timeout(8_000),
        headers: { Authorization: `Bearer ${init.token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(init.body ? { "Content-Type": "application/json" } : {}) },
        ...(init.body ? { body: JSON.stringify(init.body) } : {}),
      });
      const json: unknown = await res.json().catch(() => null);
      return { status: res.status, json: (typeof json === "object" && json !== null ? json : {}) as Record<string, unknown> };
    };

    // 1. Sign in as the App.
    const app = await call("/app", { token: jwt });
    if (app.status !== 200) {
      checks.push({ id: "auth", ok: false, label: "Sign in as the App", detail: app.status === 401 ? "GitHub refused the key. Check the App id and that this is a private key of that App." : `GitHub answered ${app.status}.` });
      return fail();
    }
    if (app.json.id !== settings.appId) {
      checks.push({ id: "auth", ok: false, label: "Sign in as the App", detail: "The key signs in as another App than the App id entered." });
      return fail();
    }
    const name = typeof app.json.name === "string" ? app.json.name : "";
    const slug = typeof app.json.slug === "string" ? app.json.slug : "";
    checks.push({ id: "auth", ok: true, label: "Sign in as the App", detail: `Signed in as ${name || slug || "the App"}.` });

    // 2. The installation belongs to this App.
    const inst = await call(`/app/installations/${settings.installationId}`, { token: jwt });
    if (inst.status !== 200) {
      checks.push({ id: "installation", ok: false, label: "Installation found", detail: inst.status === 404 ? "This App has no installation with that id. Install the App on the organisation first." : `GitHub answered ${inst.status}.` });
      return fail();
    }
    if (inst.json.id !== settings.installationId || inst.json.app_id !== settings.appId) {
      checks.push({ id: "installation", ok: false, label: "Installation found", detail: "GitHub named another installation or App than the ones entered." });
      return fail();
    }
    checks.push({ id: "installation", ok: true, label: "Installation found", detail: "The App is installed." });

    // 3. Read permissions only: NextUp never writes to GitHub.
    const extra = beyondRead(inst.json.permissions);
    if (extra) {
      checks.push({ id: "permissions", ok: false, label: "Read permissions only", detail: `The App holds more than read access (${extra}). NextUp reads only: remove the write and admin permissions in the App's settings.` });
      return fail();
    }
    checks.push({ id: "permissions", ok: true, label: "Read permissions only", detail: "The App holds read permissions only." });

    // 4. Mint a token (read-only, as a read does) and count the repositories it sees.
    const minted = await call(`/app/installations/${settings.installationId}/access_tokens`, { method: "POST", token: jwt, body: { permissions: READ } });
    const token = typeof minted.json.token === "string" ? minted.json.token : "";
    if (!token || (minted.status !== 201 && minted.status !== 200)) {
      checks.push({ id: "repositories", ok: false, label: "Repositories", detail: `GitHub did not give an installation token (answered ${minted.status}).` });
      return fail();
    }
    const tokenExtra = beyondRead(minted.json.permissions);
    if (tokenExtra) {
      checks.push({ id: "repositories", ok: false, label: "Repositories", detail: `The installation token holds more than read access (${tokenExtra}).` });
      return fail();
    }
    const repos = await call("/installation/repositories?per_page=1", { token });
    const count = typeof repos.json.total_count === "number" ? repos.json.total_count : null;
    if (repos.status !== 200 || count === null) {
      checks.push({ id: "repositories", ok: false, label: "Repositories", detail: `GitHub answered ${repos.status}.` });
      return fail();
    }
    checks.push({ id: "repositories", ok: count > 0, label: "Repositories", detail: count > 0 ? `The App can see ${count} ${count === 1 ? "repository" : "repositories"}.` : "The App is installed but can see no repository. Give it access to the repositories you want to show." });
    return count > 0 ? { ok: true, app: { name, slug }, repositories: count, checks } : fail();
  } catch (err) {
    // The reason is the kind of failure, never a message that could carry a URL or a key.
    console.warn("[github] connection test failed -", err instanceof Error ? err.name : "error");
    checks.push({ id: "auth", ok: false, label: "Sign in as the App", detail: "GitHub did not answer." });
    return fail();
  }
}
