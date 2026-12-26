// Opening a company's Jira connection: the Integration row for "jira", its settings and its token from the vault.
// The sync, the attachments of the Files tool and the work tracker all go through here. Logs carry the kind of a
// failure only: never a token, a setting or the text of an error. Not a "use server" module.
import { integrationContext, open, vaultKey } from "@/features/connectors/vault";
import { parseJiraSettings } from "@/features/integrations/jira/settings";
import type { JiraApi, JiraSettings } from "@/features/integrations/jira/types";
import { getIntegration, integrationSecrets, JIRA, type IntegrationInfo } from "@/lib/db/integrations";
import { jiraApiFor } from "./flavors";

type OpenJira = { row: IntegrationInfo; settings: JiraSettings; api: JiraApi };
export type ClosedJira =
  | { closed: "off" } // no row, or switched off
  | { closed: "settings"; error: string } // the saved settings do not parse
  | { closed: "vault-key" } // this server has no vault key
  | { closed: "no-token" } // no token is saved
  | { closed: "token" }; // the saved token does not open with the vault key

/** The company's Jira connection, or why there is none. Throws what the database throws. */
export async function openJira(companyId: string): Promise<OpenJira | ClosedJira> {
  const row = await getIntegration(companyId, JIRA);
  if (!row || !row.on) return { closed: "off" };
  const parsed = parseJiraSettings(row.settings);
  if (!parsed.ok) return { closed: "settings", error: parsed.errors[0] };
  const key = vaultKey();
  const sealed = (await integrationSecrets(companyId, JIRA))?.secretSealed ?? null;
  if (!key) return { closed: "vault-key" };
  if (!sealed) return { closed: "no-token" };
  const token = open(sealed, key, integrationContext(companyId, JIRA));
  return token ? { row, settings: parsed.settings, api: jiraApiFor(parsed.settings, token) } : { closed: "token" };
}

/** The connection for a reader that treats a Jira it cannot open like none at all: null, never a throw. A Jira that is on and does not open is logged. */
export async function jiraOrNull(companyId: string): Promise<OpenJira | null> {
  try {
    const jira = await openJira(companyId);
    if (!("closed" in jira)) return jira;
    if (jira.closed !== "off") console.warn("[jira] connection not opened:", jira.closed);
  } catch (err) {
    console.warn("[jira] connection not opened:", err instanceof Error ? err.name : "error");
  }
  return null;
}
