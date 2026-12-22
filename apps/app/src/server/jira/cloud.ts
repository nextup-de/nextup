// The Jira Cloud client (REST API v3, Basic auth: the integration account's email plus an API
// token). Implements JiraApi (features/integrations/jira/types.ts) and nothing else talks to Jira.
// A failed call throws JiraError whose message starts with the HTTP status ("401 Unauthorized"), so
// Integration.lastError tells the admin an expired token at a glance (isTokenError).
// What Cloud and Data Center do alike lives in rest.ts.
// Not a "use server" module.
import { textToAdf } from "@/features/integrations/jira/adf";
import {
  JiraError,
  type JiraApi,
  type JiraApiFactory,
  type JiraComment,
  type JiraIssue,
  type JiraVersion,
} from "@/features/integrations/jira/types";
import { asObjectLike } from "@/lib/utils/guards";
import {
  FIELDS, MAX_PAGES, PAGE, enc, issueReads, issueWrites, jiraCall, projectMethods, versionOf, versionWrites,
  type ClientOpts, type JiraCall,
} from "./rest";

const VERSION_PAGE = 50;

const issueOf = (raw: unknown): JiraIssue => raw as JiraIssue;
const commentOf = (raw: unknown): JiraComment => raw as JiraComment;

/** Who the token belongs to: Cloud names people by accountId. */
async function myselfOf(call: JiraCall) {
  const r = asObjectLike(await call("GET", "/myself"));
  if (typeof r.accountId !== "string") throw new JiraError("502 Jira did not say who the token belongs to", 502);
  return { id: r.accountId, name: typeof r.displayName === "string" ? r.displayName : r.accountId };
}

/** Jira Cloud pages a project's versions; every page is read (archived versions included). */
async function versionsOf(call: JiraCall, projectKey: string): Promise<JiraVersion[]> {
  const out: JiraVersion[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const r = asObjectLike(await call("GET", `/project/${enc(projectKey)}/version?startAt=${page * VERSION_PAGE}&maxResults=${VERSION_PAGE}`));
    const values = Array.isArray(r.values) ? r.values : [];
    for (const v of values) out.push(versionOf(v));
    if (r.isLast === true || values.length === 0) break;
  }
  return out;
}

/** JQL search with POST and a next-page token. */
async function searchOf(call: JiraCall, jql: string, o?: { changelog?: boolean }): Promise<JiraIssue[]> {
  const out: JiraIssue[] = [];
  let nextPageToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const r = asObjectLike(
      await call("POST", "/search/jql", {
        jql, maxResults: PAGE, fields: FIELDS, ...(o?.changelog ? { expand: "changelog" } : {}), ...(nextPageToken ? { nextPageToken } : {}),
      }),
    );
    for (const i of Array.isArray(r.issues) ? r.issues : []) out.push(issueOf(i));
    if (typeof r.nextPageToken !== "string" || r.isLast === true) break;
    nextPageToken = r.nextPageToken;
  }
  return out;
}

export function createCloudApi(
  s: { siteUrl: string; email: string; projectKey: string },
  token: string,
  opts: ClientOpts = {},
): JiraApi {
  const auth = "Basic " + Buffer.from(`${s.email}:${token}`).toString("base64");
  const call = jiraCall({ siteUrl: s.siteUrl, base: `${s.siteUrl}/rest/api/3`, auth }, opts);
  return {
    myself: () => myselfOf(call),
    ...projectMethods(call, (r) => r.issueTypes ?? r.values),
    versions: (projectKey) => versionsOf(call, projectKey),
    ...versionWrites(call),
    search: (jql, o) => searchOf(call, jql, o),
    ...issueReads(call, issueOf, commentOf),
    ...issueWrites(call, s.projectKey, textToAdf),
  };
}

export const cloudApi: JiraApiFactory = (settings, token) => createCloudApi(settings, token);
