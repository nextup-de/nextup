// The work tracker a company has switched on: Jira when its connection opens (server/jira/connection.ts), otherwise
// null. Not configured is absent, not an error; never throws. NOT a "use server" module.
import type { WorkTracker } from "@nextup/contracts/public";
import { jiraAccountOf } from "@/features/integrations/jira/settings";
import { jiraWorkTracker } from "@/server/connectors/jira";
import { jiraOrNull } from "@/server/jira/connection";

export async function workTrackerFor(companyId: string): Promise<WorkTracker | null> {
  const jira = await jiraOrNull(companyId);
  return jira && jiraWorkTracker(jira.api, jira.settings, jiraAccountOf(jira.row.account));
}
