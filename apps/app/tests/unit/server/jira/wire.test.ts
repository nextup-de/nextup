// What the two Jira clients (server/jira/cloud.ts, server/jira/dc.ts) send and what they make of the
// answers, pinned call by call: method, path, headers and body of every request, and every result or
// error. A fake fetch answers from a table, so the snapshot is the wire contract of both clients.
import { describe, expect, it } from "vitest";
import { JiraError, type JiraApi } from "@/features/integrations/jira/types";
import { createCloudApi } from "@/server/jira/cloud";
import { createDcApi } from "@/server/jira/dc";

type Answer = { status?: number; statusText?: string; json?: unknown; text?: string; headers?: Record<string, string> } | "throw";
type Sent = { method: string; url: string; headers: Record<string, string>; body: unknown; cache: unknown; signal: boolean };

/** A fetch that answers each request from `answers` (first match on "METHOD path-prefix") and records it. */
function recorder(answers: [string, Answer][]) {
  const sent: Sent[] = [];
  const used = new Set<number>();
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    sent.push({
      method,
      url,
      headers: { ...(init?.headers as Record<string, string>) },
      body: typeof init?.body === "string" ? JSON.parse(init.body) : init?.body,
      cache: init?.cache,
      signal: init?.signal instanceof AbortSignal,
    });
    const path = url.replace(/^https:\/\/jira\.test\/rest\/api\/\d/, "");
    const i = answers.findIndex(([k], n) => !used.has(n) && `${method} ${path}`.startsWith(k));
    if (i < 0) return new Response(JSON.stringify({ errorMessages: [`no answer for ${method} ${path}`] }), { status: 500 });
    used.add(i);
    const a = answers[i][1];
    if (a === "throw") throw new Error("socket hang up");
    const body = a.text ?? (a.json === undefined ? null : JSON.stringify(a.json));
    return new Response(body, { status: a.status ?? 200, statusText: a.statusText ?? "", headers: a.headers });
  };
  return { fetch, sent };
}

async function outcome<T>(run: () => Promise<T>): Promise<{ ok: T } | { error: { message: string; status: number; retryAfterMs: unknown } }> {
  try {
    return { ok: await run() };
  } catch (e) {
    if (!(e instanceof JiraError)) throw e;
    return { error: { message: e.message, status: e.status, retryAfterMs: e.retryAfterMs } };
  }
}

const user = { key: "u-key", name: "u-name", accountId: "acc-1", displayName: "Ann" };
const issueJson = (key: string) => ({
  id: "10" + key.length, key,
  fields: { summary: "S " + key, labels: ["a"], attachment: [{ id: "att1", filename: "f.txt", author: user }] },
  changelog: { histories: [{ id: "h1", created: "2026-01-01", author: user, items: [] }] },
});
const version = (id: string | number, extra: Record<string, unknown> = {}) => ({ id, name: "V" + id, ...extra });

/** Every method once on the happy path, then the error paths of `call`. */
const SCRIPT: [string, (api: JiraApi) => Promise<unknown>][] = [
  ["myself", (api) => api.myself()],
  ["project", (api) => api.project("NUP")],
  ["project missing", (api) => api.project("NOPE")],
  ["issueTypes", (api) => api.issueTypes("NUP")],
  ["issueTypes fallback", (api) => api.issueTypes("OLD")],
  ["issueTypes 401", (api) => api.issueTypes("NOAUTH")],
  ["permissions", (api) => api.permissions("NUP")],
  ["versions", (api) => api.versions("NUP")],
  ["createVersion", (api) => api.createVersion({ projectKey: "NUP", name: "M1", description: "d", startDate: "2026-01-01", releaseDate: null, released: true })],
  ["createVersion bare", (api) => api.createVersion({ projectKey: "NUP", name: "M2", description: "", startDate: null, releaseDate: "2026-02-02" })],
  ["updateVersion", (api) => api.updateVersion("7", { name: "M1b", startDate: null, released: false })],
  ["setFixVersions", (api) => api.setFixVersions("NUP-1", ["7", "8"])],
  ["search", (api) => api.search('project = "NUP"', { changelog: true })],
  ["search plain", (api) => api.search("labels = x")],
  ["issue", (api) => api.issue("NUP-1", { changelog: true })],
  ["issue gone", (api) => api.issue("NUP-404")],
  ["comments", (api) => api.comments("NUP-1")],
  ["createIssue epic", (api) => api.createIssue({ typeId: "1", summary: "Epic", parentKey: null, labels: ["nextup-p1"] })],
  ["createIssue child", (api) => api.createIssue({ typeId: "2", summary: "Child", parentKey: "NUP-1", labels: [] })],
  ["setSummary", (api) => api.setSummary("NUP-1", "New")],
  ["addLabel", (api) => api.addLabel("NUP-1", "nextup-removed")],
  ["addComment", (api) => api.addComment("NUP-1", "Line one\n\nLine two")],
  ["transitions", (api) => api.transitions("NUP-1")],
  ["transition", (api) => api.transition("NUP-1", "31")],
  ["429 short then ok", (api) => api.setSummary("NUP-2", "x")],
  ["429 long", (api) => api.setSummary("NUP-3", "x")],
  ["429 no header", (api) => api.setSummary("NUP-4", "x")],
  ["500 with reasons", (api) => api.setSummary("NUP-5", "x")],
  ["400 not json", (api) => api.setSummary("NUP-6", "x")],
  ["no answer", (api) => api.setSummary("NUP-7", "x")],
  ["myself without id", (api) => api.myself()],
  ["createIssue without key", (api) => api.createIssue({ typeId: "1", summary: "E", parentKey: null, labels: [] })],
  ["version without id", (api) => api.createVersion({ projectKey: "NUP", name: "M3", description: "", startDate: null, releaseDate: null })],
];

const tail: [string, Answer][] = [
  ["PUT /issue/NUP-2", { status: 429, headers: { "retry-after": "2" } }],
  ["PUT /issue/NUP-2", { status: 204 }],
  ["PUT /issue/NUP-3", { status: 429, headers: { "retry-after": "30" } }],
  ["PUT /issue/NUP-4", { status: 429 }],
  ["PUT /issue/NUP-5", { status: 500, statusText: "Server Error", json: { errorMessages: ["broken", 3], errors: { summary: "too long", n: 1 } } }],
  ["PUT /issue/NUP-6", { status: 400, text: "<html>no</html>" }],
  ["PUT /issue/NUP-7", "throw"],
  ["GET /myself", { json: { displayName: "Nobody" } }],
  ["POST /issue", { json: { id: 5 } }],
  ["POST /version", { json: { name: "no id" } }],
];

const CLOUD: [string, Answer][] = [
  ["GET /myself", { json: { accountId: "acc-bot", displayName: "Bot" } }],
  ["GET /project/NUP", { json: { id: 100, key: "NUP", name: "NextUp" } }],
  ["GET /project/NOPE", { status: 404 }],
  ["GET /issue/createmeta/NUP/issuetypes", { json: { issueTypes: [{ id: "1", name: "Epic" }, { id: "2", name: "Task", subtask: false }, { id: 3, name: "bad" }] } }],
  ["GET /issue/createmeta/OLD/issuetypes", { status: 404, statusText: "Not Found" }],
  ["GET /project/OLD", { json: { key: "OLD", issueTypes: [{ id: "9", name: "Sub", subtask: true }] } }],
  ["GET /issue/createmeta/NOAUTH/issuetypes", { status: 401, statusText: "Unauthorized" }],
  ["GET /mypermissions", { json: { permissions: { BROWSE_PROJECTS: { havePermission: true }, EDIT_ISSUES: { havePermission: true }, ADMINISTER_PROJECTS: { havePermission: false } } } }],
  ["GET /project/NUP/version?startAt=0", { json: { values: [version(7, { startDate: "2026-01-01T00:00", releaseDate: "", released: true }), version("8", { description: "x", archived: true })], isLast: false } }],
  ["GET /project/NUP/version?startAt=50", { json: { values: [version(9)], isLast: true } }],
  ["POST /version", { json: version("10", { name: "M1", startDate: "2026-01-01", released: true }) }],
  ["POST /version", { json: version("11", { releaseDate: "2026-02-02" }) }],
  ["PUT /version/7", { status: 204 }],
  ["PUT /issue/NUP-1", { status: 204 }],
  ["POST /search/jql", { json: { issues: [issueJson("NUP-1")], nextPageToken: "p2" } }],
  ["POST /search/jql", { json: { issues: [issueJson("NUP-2")], isLast: true } }],
  ["POST /search/jql", { json: { issues: [] } }],
  ["GET /issue/NUP-1?", { json: issueJson("NUP-1") }],
  ["GET /issue/NUP-404?", { status: 404 }],
  ["GET /issue/NUP-1/comment", { json: { comments: [{ id: "c1", body: "hi", author: user }] } }],
  ["POST /issue", { json: { id: "201", key: "NUP-10" } }],
  ["POST /issue", { json: { key: "NUP-11" } }],
  ["PUT /issue/NUP-1", { status: 204 }],
  ["PUT /issue/NUP-1", { status: 204 }],
  ["POST /issue/NUP-1/comment", { status: 201, json: {} }],
  ["GET /issue/NUP-1/transitions", { json: { transitions: [{ id: "31", name: "Go", to: { id: "3", name: "Doing" } }] } }],
  ["POST /issue/NUP-1/transitions", { status: 204 }],
  ...tail,
];

const DC: [string, Answer][] = [
  ["GET /myself", { json: { key: "bot-key", name: "bot", displayName: "Bot" } }],
  ["GET /project/NUP", { json: { id: 100, key: "NUP", name: "NextUp" } }],
  ["GET /project/NOPE", { status: 404 }],
  ["GET /issue/createmeta/NUP/issuetypes", { json: { values: [{ id: "1", name: "Epic" }, { id: "2", name: "Task" }] } }],
  ["GET /issue/createmeta/OLD/issuetypes", { json: { values: [] } }],
  ["GET /project/OLD", { json: { key: "OLD", issueTypes: [{ id: "9", name: "Sub", subtask: true }] } }],
  ["GET /issue/createmeta/NOAUTH/issuetypes", { status: 401, statusText: "Unauthorized" }],
  ["GET /mypermissions", { json: { permissions: { BROWSE_PROJECTS: { havePermission: true }, ADD_COMMENTS: { havePermission: true } } } }],
  ["GET /project/NUP/versions", { json: [version(7, { startDate: "2026-01-01", released: true }), version("8", { archived: true })] }],
  ["POST /version", { json: version("10", { name: "M1", startDate: "2026-01-01", released: true }) }],
  ["POST /version", { json: version("11", { releaseDate: "2026-02-02" }) }],
  ["PUT /version/7", { status: 204 }],
  ["PUT /issue/NUP-1", { status: 204 }],
  ["GET /search?", { json: { issues: [issueJson("NUP-1")], total: 2 } }],
  ["GET /search?", { json: { issues: [issueJson("NUP-2")], total: 2 } }],
  ["GET /search?", { json: { issues: [] } }],
  ["GET /issue/NUP-1?", { json: issueJson("NUP-1") }],
  ["GET /issue/NUP-404?", { status: 404 }],
  ["GET /issue/NUP-1/comment", { json: { comments: [{ id: "c1", body: "hi", author: user }, { id: "c2", body: "anon" }] } }],
  ["POST /issue", { json: { id: "201", key: "NUP-10" } }],
  ["POST /issue", { json: { key: "NUP-11" } }],
  ["PUT /issue/NUP-1", { status: 204 }],
  ["PUT /issue/NUP-1", { status: 204 }],
  ["POST /issue/NUP-1/comment", { status: 201, json: {} }],
  ["GET /issue/NUP-1/transitions", { json: { transitions: [{ id: "31", name: "Go", to: { id: "3", name: "Doing" } }] } }],
  ["POST /issue/NUP-1/transitions", { status: 204 }],
  ...tail,
];

async function play(make: (fetch: typeof globalThis.fetch, sleep: (ms: number) => Promise<void>) => JiraApi, answers: [string, Answer][]) {
  const { fetch, sent } = recorder(answers);
  const waits: number[] = [];
  const api = make(fetch, async (ms) => void waits.push(ms));
  const steps: Record<string, unknown> = {};
  for (const [name, run] of SCRIPT) {
    const from = sent.length;
    const result = await outcome(() => run(api));
    steps[name] = { result, sent: sent.slice(from) };
  }
  return { steps, waits };
}

describe("Jira clients on the wire", () => {
  it("Cloud: every request and every answer as it reads it", async () => {
    const out = await play((fetch, sleep) => createCloudApi({ siteUrl: "https://jira.test", email: "bot@acme.test", projectKey: "NUP" }, "tok", { fetch, sleep }), CLOUD);
    expect(out).toMatchSnapshot();
  });

  it("Data Center: every request and every answer as it reads it", async () => {
    const out = await play((fetch, sleep) => createDcApi({ siteUrl: "https://jira.test", projectKey: "NUP" }, "pat", { fetch, sleep }), DC);
    expect(out).toMatchSnapshot();
  });
});
