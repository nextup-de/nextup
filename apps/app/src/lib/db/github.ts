// The company's GitHub App connection (plan DEV, D4): the Integration row of system "github" - settings { appId, installationId } and the
// App's private key sealed in secretSealed with integrationContext(companyId, "github"). The key comes out in plain only through
// githubKey(), for the server that mints an installation token; every other reader gets "has a key". Every query names the company.
import { createHash } from "node:crypto";
import { integrationContext, open, vaultKey } from "@/features/connectors/vault";
import { parseGithubSettings, type GithubSettings } from "@/features/github/settings";
import { getIntegration, integrationSecrets } from "@/lib/db/integrations";

export const GITHUB = "github";

export type GithubConnection = {
  /** Null when what is saved does not parse. */
  settings: GithubSettings | null;
  on: boolean;
  hasKey: boolean;
  lastError: string | null;
  /** Non-secret, changes whenever the App, the installation, the key or the switch changes: part of a facts cache key (D14). */
  revision: string;
};

export async function githubConnection(companyId: string): Promise<GithubConnection | null> {
  const row = await getIntegration(companyId, GITHUB);
  if (!row) return null;
  const parsed = parseGithubSettings(row.settings);
  const sealed = (await integrationSecrets(companyId, GITHUB))?.secretSealed ?? "";
  const revision = createHash("sha256").update(JSON.stringify([parsed.ok ? parsed.settings : null, row.on, sealed])).digest("hex").slice(0, 16);
  return { settings: parsed.ok ? parsed.settings : null, on: row.on, hasKey: row.hasSecret, lastError: row.lastError, revision };
}

/** The private key in plain, for this company only; null when there is none, the vault key is missing or it does not open. */
export async function githubKey(companyId: string): Promise<string | null> {
  const key = vaultKey();
  const sealed = (await integrationSecrets(companyId, GITHUB))?.secretSealed;
  if (!key || !sealed) return null;
  try {
    return open(sealed, key, integrationContext(companyId, GITHUB));
  } catch {
    return null;
  }
}

/** On, with a key and settings that parse: what the `github` flag needs. */
export async function githubConnected(companyId: string): Promise<boolean> {
  const c = await githubConnection(companyId);
  return !!c && c.on && c.hasKey && c.settings !== null;
}
