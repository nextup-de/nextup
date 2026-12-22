// The Jira Data Center client (9.x, REST API v2, Authorization: Bearer <personal access token>).
// Implements JiraApi (features/integrations/jira/types.ts), the twin of cloud.ts: plain-text bodies
// (no ADF), search with GET and startAt paging, and people identified by `key` (Data Center has no
// accountId), so JiraAccount.id and JiraUserRef.accountId carry the user's key.
// A failed call throws JiraError whose message starts with the HTTP status ("401 Unauthorized"), so
// Integration.lastError tells the admin an expired token at a glance (isTokenError).
// What Cloud and Data Center do alike lives in rest.ts.
// Not a "use server" module.
import {
  JiraError,
  type JiraApi,
  type JiraApiFactory,
  type JiraAttachment,
  type JiraComment,
  type JiraHistory,
  type JiraIssue,
  type JiraUserRef,
  type JiraVersion,
} from "@/features/integrations/jira/types";
import { asObjectLike } from "@/lib/utils/guards";
import {
  FIELDS, MAX_PAGES, PAGE, enc, issueReads, issueWrites, jiraCall, projectMethods, versionOf, versionWrites,
  type ClientOpts, type JiraCall,
} from "./rest";

/** A Data Center user ({ key, name, displayName }) as the contract's reference: the key is the id. */
function userRef(raw: unknown): JiraUserRef | undefined {
  const u = asObjectLike(raw);
  const id = typeof u.key === "string" && u.key ? u.key : typeof u.name === "string" && u.name ? u.name : null;
  if (id === null) return undefined;
  return { accountId: id, ...(typeof u.displayName === "string" ? { displayName: u.displayName } : {}) };
}

function issueOf(raw: unknown): JiraIssue {
  let i = raw as JiraIssue;
  // Attachments carry their author as a Data Center user: key and display name, like comments.
  const attachment = asObjectLike(asObjectLike(raw).fields).attachment;
  if (Array.isArray(attachment)) i = { ...i, fields: { ...i.fields, attachment: attachment.map((a) => ({ ...(a as JiraAttachment), author: userRef(asObjectLike(a).author) })) } };
  const histories = asObjectLike(asObjectLike(raw).changelog).histories;
  if (!Array.isArray(histories)) return i;
  return {
    ...i,
    changelog: { histories: histories.map((h): JiraHistory => ({ ...(h as JiraHistory), author: userRef(asObjectLike(h).author) })) },
  };
}

function commentOf(raw: unknown): JiraComment {
  return { ...(raw as JiraComment), author: userRef(asObjectLike(raw).author) };
}

/** Who the token belongs to: Data Center names people by key (or name). */
async function myselfOf(call: JiraCall) {
  const r = asObjectLike(await call("GET", "/myself"));
  const id = typeof r.key === "string" && r.key ? r.key : typeof r.name === "string" && r.name ? r.name : null;
  if (id === null) throw new JiraError("502 Jira did not say who the token belongs to", 502);
  return { id, name: typeof r.displayName === "string" ? r.displayName : id };
}

/** Data Center answers the project's versions as one array (archived ones included). */
async function versionsOf(call: JiraCall, projectKey: string): Promise<JiraVersion[]> {
  const r = await call("GET", `/project/${enc(projectKey)}/versions`);
  return (Array.isArray(r) ? r : []).map(versionOf);
}

/** JQL search with GET and startAt paging, until `total` is reached. */
async function searchOf(call: JiraCall, jql: string, o?: { changelog?: boolean }): Promise<JiraIssue[]> {
  const out: JiraIssue[] = [];
  let startAt = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const q = `jql=${enc(jql)}&fields=${FIELDS.join(",")}&startAt=${startAt}&maxResults=${PAGE}${o?.changelog ? "&expand=changelog" : ""}`;
    const r = asObjectLike(await call("GET", `/search?${q}`));
    const list = Array.isArray(r.issues) ? r.issues : [];
    for (const i of list) out.push(issueOf(i));
    startAt += list.length;
    if (list.length === 0 || typeof r.total !== "number" || startAt >= r.total) break;
  }
  return out;
}

export function createDcApi(
  s: { siteUrl: string; projectKey: string },
  token: string,
  opts: ClientOpts = {},
): JiraApi {
  const call = jiraCall({ siteUrl: s.siteUrl, base: `${s.siteUrl}/rest/api/2`, auth: "Bearer " + token }, opts);
  return {
    myself: () => myselfOf(call),
    ...projectMethods(call, (r) => r.values ?? r.issueTypes),
    versions: (projectKey) => versionsOf(call, projectKey),
    ...versionWrites(call),
    search: (jql, o) => searchOf(call, jql, o),
    ...issueReads(call, issueOf, commentOf),
    ...issueWrites(call, s.projectKey, (text) => text),
  };
}

export const dcApi: JiraApiFactory = (settings, token) => createDcApi(settings, token);
