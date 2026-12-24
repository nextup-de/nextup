// What the console's Jira connector and its overview share. Not a "use server" module: in one, every
// export is a public action anyone can call by id.
import { integrationContext, open, seal, vaultKey } from "@/features/connectors/vault";
import { jiraStatusView } from "@/features/integrations/jira/view";
import { getIntegration, integrationSecrets, JIRA } from "@/lib/db/integrations";

export const sealSecret = (plain: string, key: Buffer, companyId: string): string => seal(plain, key, integrationContext(companyId, JIRA));

/** The saved API token in plain, or null when there is none or it does not open (another key). Stays on the server. */
export async function storedToken(companyId: string): Promise<string | null> {
  const key = vaultKey();
  const sealed = (await integrationSecrets(companyId, JIRA))?.secretSealed;
  return key && sealed ? open(sealed, key, integrationContext(companyId, JIRA)) : null;
}

/** Is the company's Jira connector on; false when nothing was saved. */
export async function jiraOn(companyId: string): Promise<boolean> {
  const row = await getIntegration(companyId, JIRA);
  return row !== null && jiraStatusView(row).on;
}
