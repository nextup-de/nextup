// Outbound to the Bot Framework: an app token by client credentials, and the activity post.
import type { TeamsApp } from "@/features/teams/config";
import { appTokenCache } from "@/server/connectors/app-token";

const BOT_SCOPE = "https://api.botframework.com/.default";
const tokens = appTokenCache();

/** Forget the cached app token (tests). */
export function resetAppToken(): void {
  tokens.clear();
}

/** The bot's app token, cached until 5 minutes before it expires. `now` is in ms. */
export async function appToken(app: TeamsApp, now: number = Date.now()): Promise<string> {
  const answer = await tokens.get(
    { url: app.tokenUrl, clientId: app.appId, clientSecret: app.password, scope: BOT_SCOPE, timeoutMs: 10_000, fallbackSeconds: 3600 },
    { now },
  );
  if (answer.ok) return answer.token;
  throw new Error(answer.refused ? `bot token endpoint ${answer.refused.status}` : "bot token endpoint sent no access_token");
}

/** Post an activity into a conversation. `id` is the new activity's id, or null when the answer had none. */
export async function sendActivity(
  app: TeamsApp,
  serviceUrl: string,
  conversationId: string,
  activity: unknown,
  now: number = Date.now(),
): Promise<{ status: number; id: string | null }> {
  const token = await appToken(app, now);
  const res = await fetch(`${serviceUrl.replace(/\/+$/, "")}/v3/conversations/${encodeURIComponent(conversationId)}/activities`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify(activity),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  let id: string | null = null;
  if (res.ok) {
    try {
      const body = (await res.json()) as { id?: unknown };
      id = typeof body.id === "string" && body.id ? body.id : null;
    } catch {
      id = null;
    }
  }
  return { status: res.status, id };
}

/** 429 and 5xx are worth another try; 401, 403, 404 and every other 4xx are not. */
export function retryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}
