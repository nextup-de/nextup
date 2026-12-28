// The one way NextUp talks to Microsoft Graph: the address, the request with its token and time limit, what a refusal means,
// and one GET as the signed-in person. The tokens come from graph-token.ts (the person) and app-token.ts (NextUp itself).
//
// Logs statuses and timings only: never a name, a path, a share id or a token.
//
// NOT a "use server" module: nothing here checks who is asking. Callers pass the viewer.
import { graphAccessToken } from "./graph-token";

export const GRAPH_HOST = "https://graph.microsoft.com/";
export const GRAPH = `${GRAPH_HOST}v1.0`;
/** The scope of a token NextUp gets as itself: every application permission it was given. */
export const GRAPH_APP_SCOPE = `${GRAPH_HOST}.default`;
/** A person waits for the answer. */
const PERSON_TIMEOUT_MS = 5_000;

export type GraphViewer = { companyId: string; userId: string };
export type GraphFailure = "not-connected" | "no-access" | "offline";

type GraphRequest = { method?: string; headers?: Record<string, string>; body?: BodyInit; timeoutMs: number; fetch?: typeof fetch };

/** One request with its token. Throws on a network error and when the time is up. */
export function graphFetch(token: string, url: string, { headers, timeoutMs, fetch: doFetch = fetch, ...init }: GraphRequest): Promise<Response> {
  return doFetch(url, {
    ...init,
    headers: { authorization: `Bearer ${token}`, ...headers },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
}

/** A refused token is not-connected, 403 and 404 are no-access, everything else (429, 5xx) is offline. */
export function graphFailure(status: number): GraphFailure {
  if (status === 401) return "not-connected";
  if (status === 403 || status === 404) return "no-access";
  return "offline";
}

/** One GET as this person, at most 5 seconds. Never throws: no token is not-connected, a timeout or a network error is offline. */
export async function graphGetAs(v: GraphViewer, url: string, what: string): Promise<{ ok: true; json: unknown } | { ok: false; why: GraphFailure }> {
  const started = Date.now();
  try {
    const token = await graphAccessToken(v.companyId, v.userId);
    if (!token) return { ok: false, why: "not-connected" };
    const res = await graphFetch(token, url, { timeoutMs: PERSON_TIMEOUT_MS });
    if (!res.ok) {
      console.warn(`[files] ${what} answered ${res.status} after ${Date.now() - started}ms`);
      return { ok: false, why: graphFailure(res.status) };
    }
    return { ok: true, json: await res.json() };
  } catch (err) {
    console.warn(`[files] ${what} failed after ${Date.now() - started}ms:`, err instanceof Error ? err.name : "error");
    return { ok: false, why: "offline" };
  }
}
