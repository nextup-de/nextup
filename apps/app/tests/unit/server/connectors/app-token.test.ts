import { afterEach, describe, expect, it, vi } from "vitest";
import { appTokenCache } from "@/server/connectors/app-token";

const ASK = { url: "https://login.example/token", clientId: "app", clientSecret: "s", scope: "x/.default", timeoutMs: 1_000 };
const HOUR = 3_600_000;
const answering = (body: unknown, status = 200) => {
  const f = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", f);
  return f;
};

describe("app tokens (client credentials)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks once and again five minutes before the token expires", async () => {
    const f = answering({ access_token: "tok", expires_in: 3600 });
    const tokens = appTokenCache();
    expect(await tokens.get(ASK, { now: 0 })).toEqual({ ok: true, token: "tok" });
    await tokens.get(ASK, { now: HOUR - 5 * 60_000 - 1 });
    expect(f).toHaveBeenCalledTimes(1);
    await tokens.get(ASK, { now: HOUR - 5 * 60_000 });
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("asks again next time when the answer names no lifetime, unless the caller gives one", async () => {
    const f = answering({ access_token: "tok" });
    const tokens = appTokenCache();
    await tokens.get(ASK, { now: 0 });
    await tokens.get(ASK, { now: 1 });
    expect(f).toHaveBeenCalledTimes(2);
    const kept = appTokenCache();
    await kept.get({ ...ASK, fallbackSeconds: 3600 }, { now: 0 });
    await kept.get({ ...ASK, fallbackSeconds: 3600 }, { now: 1 });
    expect(f).toHaveBeenCalledTimes(3);
  });

  it("shares nothing between two caches, and forgets on clear", async () => {
    const f = answering({ access_token: "tok", expires_in: 3600 });
    const one = appTokenCache();
    await one.get(ASK, { now: 0 });
    await appTokenCache().get(ASK, { now: 0 });
    expect(f).toHaveBeenCalledTimes(2);
    one.clear();
    await one.get(ASK, { now: 0 });
    expect(f).toHaveBeenCalledTimes(3);
  });

  it("hands back a refusal and keeps nothing of it", async () => {
    const f = answering({ error: "invalid_client" }, 401);
    const tokens = appTokenCache();
    const refused = await tokens.get(ASK, { now: 0 });
    expect(refused.ok ? null : refused.refused?.status).toBe(401);
    answering({ access_token: "" });
    expect(await tokens.get(ASK, { now: 0 })).toEqual({ ok: false, refused: null });
    expect(f).toHaveBeenCalledTimes(1);
  });
});
