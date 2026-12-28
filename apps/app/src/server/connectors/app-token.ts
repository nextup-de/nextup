// Tokens NextUp gets as itself from Microsoft (client credentials): the directory, the folder job and the Teams bot. Each caller
// makes its own cache, so a token never crosses from one use to another. Tokens live in memory only and are never logged.
//
// NOT a "use server" module: nothing here checks who is asking.

/** A token is asked for again this long before it expires. */
const EARLY_MS = 5 * 60_000;

export type AppTokenRequest = {
  url: string;
  clientId: string;
  clientSecret: string;
  scope: string;
  timeoutMs: number;
  /** How long a token counts when the answer does not say: 0 asks again next time. */
  fallbackSeconds?: number;
};

/** The token; or the answer that refused it; or an answer that said yes and carried no token. */
export type AppTokenAnswer = { ok: true; token: string } | { ok: false; refused: Response | null };

function secondsOf(expiresIn: unknown, fallback: number): number {
  return typeof expiresIn === "number" ? expiresIn : Number(expiresIn) || fallback;
}

/** A cache of app tokens. A network error or a timeout is thrown, for the caller to word. */
export function appTokenCache() {
  const tokens = new Map<string, { token: string; until: number }>();

  async function get(ask: AppTokenRequest, opts: { fetch?: typeof fetch; now?: number } = {}): Promise<AppTokenAnswer> {
    const now = opts.now ?? Date.now();
    const key = `${ask.url}|${ask.clientId}`;
    const hit = tokens.get(key);
    if (hit && now < hit.until) return { ok: true, token: hit.token };
    const res = await (opts.fetch ?? fetch)(ask.url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: ask.clientId,
        client_secret: ask.clientSecret,
        scope: ask.scope,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(ask.timeoutMs),
    });
    if (!res.ok) return { ok: false, refused: res };
    const body = (await res.json()) as { access_token?: unknown; expires_in?: unknown };
    if (typeof body.access_token !== "string" || !body.access_token) return { ok: false, refused: null };
    const seconds = secondsOf(body.expires_in, ask.fallbackSeconds ?? 0);
    tokens.set(key, { token: body.access_token, until: (opts.now ?? Date.now()) + seconds * 1000 - EARLY_MS });
    return { ok: true, token: body.access_token };
  }

  return { get, clear: () => tokens.clear() };
}
