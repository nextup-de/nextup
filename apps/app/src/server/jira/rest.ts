// What the two Jira clients share: the HTTP call (auth header, timeout, one short 429 wait, errors that
// start with the status), version parsing, and the methods Cloud (REST v3, cloud.ts) and Data Center
// (REST v2, dc.ts) answer the same way. Each client adds what differs: who `myself` is, paging,
// how people and comment bodies look.
// Not a "use server" module.
import {
  JiraError,
  type JiraApi,
  type JiraComment,
  type JiraIssue,
  type JiraIssueType,
  type JiraPermissions,
  type JiraProjectInfo,
  type JiraTransition,
  type JiraVersion,
} from "@/features/integrations/jira/types";
import { asObjectLike } from "@/lib/utils/guards";
import { errorText } from "@/lib/utils/errors";

const TIMEOUT_MS = 20_000;
/** A 429 that asks for a short wait is waited out once; a longer one ends the round (the runner backs off). */
const MAX_INLINE_WAIT_MS = 5_000;
export const PAGE = 100;
export const MAX_PAGES = 20;
export const FIELDS = ["summary", "status", "issuetype", "parent", "labels", "updated", "fixVersions", "attachment"];

export type ClientOpts = { fetch?: typeof fetch; sleep?: (ms: number) => Promise<void> };
/** One call. `allow404` turns a missing thing into null. */
export type JiraCall = (method: string, path: string, body?: unknown, allow404?: boolean) => Promise<unknown>;

export const enc = encodeURIComponent;

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Jira's own words for what went wrong, short, for the error line. */
function reasonOf(body: unknown): string {
  const b = asObjectLike(body);
  const msgs = Array.isArray(b.errorMessages) ? b.errorMessages.filter((m): m is string => typeof m === "string") : [];
  const fields = Object.values(asObjectLike(b.errors)).filter((m): m is string => typeof m === "string");
  return [...msgs, ...fields].join("; ").slice(0, 200);
}

function retryAfterOf(res: Response): number | null {
  const raw = res.headers.get("retry-after");
  const s = raw === null ? NaN : Number(raw);
  return Number.isFinite(s) && s >= 0 ? Math.ceil(s * 1000) : null;
}

/** The answer's JSON, or null for an empty or unreadable body. */
async function jsonOf(res: Response): Promise<unknown> {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

/** The call function both clients use: `base` is the REST root, `auth` the whole Authorization header. */
export function jiraCall(c: { siteUrl: string; base: string; auth: string }, opts: ClientOpts): JiraCall {
  const doFetch = opts.fetch ?? fetch;
  const sleep = opts.sleep ?? wait;
  return async function call(method, path, body, allow404 = false) {
    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await doFetch(c.base + path, {
          method,
          headers: { authorization: c.auth, accept: "application/json", ...(body !== undefined ? { "content-type": "application/json" } : {}) },
          body: body !== undefined ? JSON.stringify(body) : undefined,
          cache: "no-store",
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch (e) {
        throw new JiraError(`0 No answer from ${new URL(c.siteUrl).host}: ${errorText(e)}`.slice(0, 300), 0);
      }
      if (res.status === 429) {
        const after = retryAfterOf(res);
        if (attempt === 0 && after !== null && after <= MAX_INLINE_WAIT_MS) {
          await sleep(after);
          continue;
        }
        throw new JiraError("429 Too Many Requests: Jira asked us to slow down", 429, after ?? 60_000);
      }
      if (res.status === 404 && allow404) return null;
      const json = await jsonOf(res);
      if (!res.ok) {
        const why = reasonOf(json);
        throw new JiraError(`${res.status} ${res.statusText || "Error"}${why ? ": " + why : ""}`.slice(0, 300), res.status);
      }
      return json;
    }
  };
}

/** A Jira version as the contract has it: dates stay `YYYY-MM-DD`, a missing or empty one is undefined. */
export function versionOf(raw: unknown): JiraVersion {
  const v = asObjectLike(raw);
  const date = (x: unknown): string | undefined => (typeof x === "string" && /^\d{4}-\d{2}-\d{2}/.test(x) ? x.slice(0, 10) : undefined);
  if (typeof v.id !== "string" && typeof v.id !== "number") throw new JiraError("502 Jira did not return the version's id", 502);
  return {
    id: String(v.id), name: typeof v.name === "string" ? v.name : "", ...(typeof v.description === "string" && v.description ? { description: v.description } : {}),
    ...(date(v.startDate) ? { startDate: date(v.startDate) } : {}), ...(date(v.releaseDate) ? { releaseDate: date(v.releaseDate) } : {}),
    released: v.released === true, archived: v.archived === true,
  };
}

/**
 * The project, its issue types and the account's permissions. `typeList` picks the list out of the
 * createmeta answer (Cloud and Data Center name it differently).
 */
export function projectMethods(call: JiraCall, typeList: (r: Record<string, unknown>) => unknown): Pick<JiraApi, "project" | "issueTypes" | "permissions"> {
  return {
    async project(key): Promise<JiraProjectInfo | null> {
      const r = asObjectLike(await call("GET", `/project/${enc(key)}`, undefined, true));
      return typeof r.key === "string" ? { id: String(r.id ?? ""), key: r.key, name: typeof r.name === "string" ? r.name : r.key } : null;
    },

    async issueTypes(projectKey): Promise<JiraIssueType[]> {
      const pick = (list: unknown): JiraIssueType[] =>
        (Array.isArray(list) ? list : []).flatMap((t) => {
          const x = asObjectLike(t);
          return typeof x.id === "string" && typeof x.name === "string" ? [{ id: x.id, name: x.name, subtask: x.subtask === true }] : [];
        });
      try {
        const r = asObjectLike(await call("GET", `/issue/createmeta/${enc(projectKey)}/issuetypes`));
        const types = pick(typeList(r));
        if (types.length) return types;
      } catch (e) {
        if (!(e instanceof JiraError) || e.status === 401 || e.status === 429) throw e;
      }
      // Older sites and restricted accounts: the project itself lists its types.
      return pick(asObjectLike(await call("GET", `/project/${enc(projectKey)}`)).issueTypes);
    },

    async permissions(projectKey): Promise<JiraPermissions> {
      const names = ["BROWSE_PROJECTS", "CREATE_ISSUES", "EDIT_ISSUES", "TRANSITION_ISSUES", "ADD_COMMENTS", "ADMINISTER_PROJECTS"];
      const r = asObjectLike(asObjectLike(await call("GET", `/mypermissions?projectKey=${enc(projectKey)}&permissions=${names.join(",")}`)).permissions);
      const has = (n: string) => asObjectLike(r[n]).havePermission === true;
      return { browse: has(names[0]), create: has(names[1]), edit: has(names[2]), transition: has(names[3]), comment: has(names[4]), administer: has(names[5]) };
    },
  };
}

/** Writing versions needs the Administer Projects permission; a refusal is a JiraError with the status first. */
export function versionWrites(call: JiraCall): Pick<JiraApi, "createVersion" | "updateVersion" | "setFixVersions"> {
  return {
    async createVersion(p) {
      return versionOf(await call("POST", "/version", {
        name: p.name, project: p.projectKey, released: p.released === true,
        ...(p.description ? { description: p.description } : {}),
        ...(p.startDate ? { startDate: p.startDate } : {}),
        ...(p.releaseDate ? { releaseDate: p.releaseDate } : {}),
      }));
    },
    async updateVersion(id, patch) {
      // Only the keys present are sent; a date of null is sent as null, which clears it in Jira.
      const body: Record<string, unknown> = {};
      for (const k of ["name", "description", "startDate", "releaseDate", "released", "archived"] as const) if (patch[k] !== undefined) body[k] = patch[k];
      await call("PUT", `/version/${enc(id)}`, body);
    },
    async setFixVersions(issueKey, versionIds) {
      await call("PUT", `/issue/${enc(issueKey)}`, { fields: { fixVersions: versionIds.map((id) => ({ id })) } });
    },
  };
}

/** One issue and its comments; `issueOf` and `commentOf` turn the client's JSON into the contract's shape. */
export function issueReads(
  call: JiraCall,
  issueOf: (raw: unknown) => JiraIssue,
  commentOf: (raw: unknown) => JiraComment,
): Pick<JiraApi, "issue" | "comments"> {
  return {
    async issue(key, o) {
      const q = `fields=${FIELDS.join(",")}${o?.changelog ? "&expand=changelog" : ""}`;
      const r = await call("GET", `/issue/${enc(key)}?${q}`, undefined, true);
      return r === null ? null : issueOf(r);
    },

    async comments(key): Promise<JiraComment[]> {
      const out: JiraComment[] = [];
      for (let page = 0; page < MAX_PAGES; page++) {
        const r = asObjectLike(await call("GET", `/issue/${enc(key)}/comment?startAt=${page * PAGE}&maxResults=${PAGE}&orderBy=created`));
        const list = Array.isArray(r.comments) ? r.comments : [];
        out.push(...list.map(commentOf));
        if (list.length < PAGE) break;
      }
      return out;
    },
  };
}

/** Creating, editing, labelling, commenting on and moving issues. `commentBody` is ADF on Cloud, plain text on Data Center. */
export function issueWrites(
  call: JiraCall,
  projectKey: string,
  commentBody: (text: string) => unknown,
): Pick<JiraApi, "createIssue" | "setSummary" | "addLabel" | "addComment" | "transitions" | "transition"> {
  return {
    async createIssue(p) {
      const r = asObjectLike(
        await call("POST", "/issue", {
          fields: {
            project: { key: projectKey }, issuetype: { id: p.typeId }, summary: p.summary, labels: p.labels,
            ...(p.parentKey ? { parent: { key: p.parentKey } } : {}),
          },
        }),
      );
      if (typeof r.key !== "string") throw new JiraError("502 Jira did not return the new issue's key", 502);
      return { id: String(r.id ?? ""), key: r.key };
    },

    async setSummary(key, summary) {
      await call("PUT", `/issue/${enc(key)}`, { fields: { summary } });
    },

    async addLabel(key, label) {
      await call("PUT", `/issue/${enc(key)}`, { update: { labels: [{ add: label }] } });
    },

    async addComment(key, text) {
      await call("POST", `/issue/${enc(key)}/comment`, { body: commentBody(text) });
    },

    async transitions(key): Promise<JiraTransition[]> {
      const r = asObjectLike(await call("GET", `/issue/${enc(key)}/transitions`));
      return (Array.isArray(r.transitions) ? r.transitions : []) as JiraTransition[];
    },

    async transition(key, transitionId) {
      await call("POST", `/issue/${enc(key)}/transitions`, { transition: { id: transitionId } });
    },
  };
}
