// What the server is configured with, as /admin/connections shows it. Pure: takes the env, returns
// rows, never a secret's value - only whether it is set and whether it is still the placeholder
// from .env.example. tests/unit/features/admin/environment.test.ts.
import { appOrigin, servedOverHttps, tenantMode } from "@/features/tenant/urls";
import type { Tone } from "./nav";
import { vaultKey } from "@/features/connectors/vault";

export type EnvRow = { label: string; value: string; tone: Tone; hint?: string };

type Env = Record<string, string | undefined>;

const PLACEHOLDER = "change-me";

/**
 * `value`, or null when it is unset or is the placeholder on a box served over https. compose.yml
 * only checks that AUTH_SECRET and ADMIN_ACCESS_CODE are set, so a public box started from a copied
 * .env.example would open /admin to "change-me" and sign its cookies with a secret anyone can read
 * in this repository. The rows below flag it; the admin login, isAdmin() and issueSession() refuse
 * it. Over plain http - a laptop - it still works, so `npm run dev`, `next start` and the e2e
 * suites run from a copied .env.local as before.
 */
export function usableSecret(value: string | undefined, env: Env = process.env): string | null {
  if (!value) return null;
  if (value.trim() === PLACEHOLDER && servedOverHttps(env)) return null;
  return value;
}

/** The shortest AUTH_SECRET a stack with a database accepts: what `openssl rand -hex 16` gives, half of what install.sh writes. */
export const AUTH_SECRET_MIN = 32;

/** Values that are somebody's example, not a secret: refused as AUTH_SECRET wherever there is a database. Compared lower case. */
const KNOWN_PLACEHOLDERS = new Set([PLACEHOLDER, "changeme", "change_me", "change-this", "replace-me", "secret", "dev-secret", "development", "password", "test", "nextup"]);

/**
 * AUTH_SECRET as the cookies may be signed with it, or null. With a database (a real stack, also over plain http behind a
 * proxy) it must have at least 32 characters and not be a known placeholder: a short or guessable secret lets anyone sign
 * a session cookie, the manager's or an admin's included. Without one - the local demo, `npm run dev` from a copied
 * .env.example - the rule of usableSecret is kept, so nothing changes on a laptop. Review of 18 Dec 2026, finding 8.
 */
export function usableAuthSecret(value: string | undefined, env: Env = process.env): string | null {
  if (!env.DATABASE_URL) return usableSecret(value, env);
  if (!value) return null;
  if (KNOWN_PLACEHOLDERS.has(value.trim().toLowerCase()) || value.length < AUTH_SECRET_MIN) return null;
  return value;
}

function secret(env: Env, key: string, label: string, why: string): EnvRow {
  const v = env[key];
  if (!v) return { label, value: "not set", tone: "bad", hint: why };
  if (v === PLACEHOLDER) return { label, value: "still the .env.example placeholder", tone: "bad", hint: why };
  if (key === "AUTH_SECRET" && env.DATABASE_URL && usableAuthSecret(v, env) === null) {
    return { label, value: `refused: ${v.length < AUTH_SECRET_MIN ? `only ${v.length} characters, at least ${AUTH_SECRET_MIN} needed` : "a known placeholder"}`, tone: "bad", hint: "openssl rand -hex 32" };
  }
  if (v.length < 16) return { label, value: `set, but only ${v.length} characters`, tone: "warn", hint: "openssl rand -base64 24" };
  return { label, value: "set", tone: "ok" };
}

/**
 * `stage`: the stage of the one company a stack serves, when there is one. A demo-stage company is
 * what LOGIN_DEMO_FILL is for (install.sh --stage demo turns it on), so there it is no warning.
 */
export function describeEnvironment(env: Env, stage?: string): EnvRow[] {
  const mode = tenantMode(env);
  const origin = appOrigin(env);
  const https = servedOverHttps(env);
  const addressing =
    mode === "single"
      ? `single - ${env.COMPANY_SLUG || "COMPANY_SLUG not set"} at ${origin}`
      : mode === "subdomain"
        ? `subdomain - acme.${new URL(origin).host}`
        : `path - ${new URL(origin).host}/acme`;
  return [
    secret(env, "AUTH_SECRET", "AUTH_SECRET", "Signs every session and the admin cookie."),
    secret(env, "ADMIN_ACCESS_CODE", "ADMIN_ACCESS_CODE", "The code that opens this page."),
    {
      label: "Addressing",
      value: addressing,
      tone: mode === "single" && !env.COMPANY_SLUG ? "bad" : "ok",
      hint: mode === "single" && !env.COMPANY_SLUG ? "Single mode serves one company: set COMPANY_SLUG." : undefined,
    },
    {
      label: "Secure cookies",
      // Mirrors secureCookies() in src/server/issue-session.ts: https turns it on by itself.
      value: env.COOKIE_SECURE === "true" ? "on" : https ? "on - served over https" : "off",
      tone: "ok",
      hint: env.COOKIE_SECURE !== "true" && !https ? "Fine on a laptop over http. Anywhere public, serve https." : undefined,
    },
    {
      label: "Admin demo fill",
      value: env.ADMIN_DEMO_FILL === "true" ? "on - the admin code is in the login page source" : "off",
      tone: env.ADMIN_DEMO_FILL === "true" ? "warn" : "ok",
      hint: env.ADMIN_DEMO_FILL === "true" ? "Demo boxes only." : undefined,
    },
    {
      label: "Login demo fill",
      value: env.LOGIN_DEMO_FILL === "true" ? "on - demo-stage companies list their people at login" : "off",
      tone: env.LOGIN_DEMO_FILL === "true" && stage !== "demo" ? "warn" : "ok",
      hint: env.LOGIN_DEMO_FILL === "true" ? "Sandbox, pilot and live companies ignore it - their people always need their own code." : undefined,
    },
    {
      label: "Microsoft sign-in",
      value: env.ENTRA_CLIENT_ID && env.ENTRA_CLIENT_SECRET ? "configured - on per company in Companies" : "off",
      tone: Boolean(env.ENTRA_CLIENT_ID) !== Boolean(env.ENTRA_CLIENT_SECRET) ? "warn" : "ok",
      hint: Boolean(env.ENTRA_CLIENT_ID) !== Boolean(env.ENTRA_CLIENT_SECRET) ? "Set both ENTRA_CLIENT_ID and ENTRA_CLIENT_SECRET." : undefined,
    },
    {
      label: "Microsoft 365 token vault",
      value: vaultKey(env) ? "set - people can connect Microsoft 365 where the company allows it" : env.CONNECTOR_VAULT_KEY ? "invalid" : "off",
      tone: env.CONNECTOR_VAULT_KEY && !vaultKey(env) ? "warn" : "ok",
      hint: env.CONNECTOR_VAULT_KEY && !vaultKey(env) ? "CONNECTOR_VAULT_KEY must be 64 hex characters (openssl rand -hex 32)." : undefined,
    },
  ];
}
