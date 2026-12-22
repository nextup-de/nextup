// Every address a token can call has a body limit and a rate limit (review of 22 Dec 2026).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET, POST } from "@/app/api/[company]/events/route";
import { POST as postDocuments } from "@/app/api/[company]/knowledge/documents/route";
import { POST as postUser } from "@/app/api/scim/[company]/v2/Users/route";
import { getDb } from "@/lib/db/client";
import { saveIntegration, setIntegrationOn } from "@/lib/db/integrations";
import { createToken } from "@/lib/db/tokens";
import { endpointOf, parseBody, V1Failure } from "@/server/api/handle";
import { BODY_MAX } from "@/server/request-body";
import { RULES } from "@/server/throttle";

const db = getDb();
const SLUG = "api-limits";
const tokens = { n8n: "", scim: "" };
let n8nId = "";

const params = { params: Promise.resolve({ company: SLUG }) } as never;
const request = (token: string, body?: string) =>
  new Request(`http://x/api/${SLUG}`, { method: body === undefined ? "GET" : "POST", body, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" } });
// The routes' inferred type has an undefined in it (their shared auth answers either an error or a token).
const getEvents = async (r: Request, c: never) => (await GET(r, c))!;
const postEvent = async (r: Request, c: never) => (await POST(r, c))!;
/** Valid JSON of more than `max` bytes. */
const over = (max: number) => JSON.stringify({ documents: [], pad: "x".repeat(max) });

beforeAll(async () => {
  await db.company.deleteMany({ where: { slug: SLUG } });
  const companyId = (await db.company.create({ data: { slug: SLUG, name: "Limits", seedJson: {} } })).id;
  tokens.n8n = await createToken(companyId, "n8n", ["events:read", "events:write", "knowledge:write"]);
  tokens.scim = await createToken(companyId, "scim", ["scim"]);
  n8nId = (await db.apiToken.findFirstOrThrow({ where: { companyId, name: "n8n" } })).id;
  const scimId = (await db.apiToken.findFirstOrThrow({ where: { companyId, name: "scim" } })).id;
  await saveIntegration({ companyId, system: "scim", settings: { tokenId: scimId }, updatedBy: null });
  await setIntegrationOn(companyId, "scim", true, null);
});
beforeEach(async () => {
  await db.rateCounter.deleteMany({});
});
afterAll(async () => {
  await db.rateCounter.deleteMany({});
  await db.company.deleteMany({ where: { slug: SLUG } });
  await db.$disconnect();
});

describe("a body over the limit is a 413", () => {
  it("on events, documents and SCIM", async () => {
    expect((await postEvent(request(tokens.n8n, over(BODY_MAX.event)), params)).status).toBe(413);
    expect((await postDocuments(request(tokens.n8n, over(BODY_MAX.documents)), params)).status).toBe(413);
    expect((await postUser(request(tokens.scim, over(BODY_MAX.scim)), params)).status).toBe(413);
  });

  it("on API v1", async () => {
    const err = await parseBody(endpointOf("cases.create"), request(tokens.n8n, over(BODY_MAX.apiV1))).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(V1Failure);
    expect((err as V1Failure).status).toBe(413);
  });

  it("and a body that is only wrong stays a 400", async () => {
    expect((await postEvent(request(tokens.n8n, "{nope"), params)).status).toBe(400);
    expect((await postDocuments(request(tokens.n8n, "{nope"), params)).status).toBe(400);
  });

  it("lets a full batch of documents through", async () => {
    const documents = Array.from({ length: 100 }, (_, i) => ({ externalId: `d${i}`, title: "T", body: "ü".repeat(20_000), classification: "internal" }));
    const res = await postDocuments(request(tokens.n8n, JSON.stringify({ documents })), params);
    expect(await res.json()).toEqual({ ok: true, written: 100 });
  });
});

describe("one limit per token", () => {
  it("counts events and documents together with API v1 and answers 429 with retry-after", async () => {
    await db.rateCounter.create({ data: { key: `apiV1|${n8nId}`, count: RULES.apiV1.limit - 1, resetAt: new Date(Date.now() + 30_000) } });
    expect((await getEvents(request(tokens.n8n), params)).status).toBe(200);
    for (const res of [await getEvents(request(tokens.n8n), params), await postEvent(request(tokens.n8n, "{}"), params), await postDocuments(request(tokens.n8n, "{}"), params)]) {
      expect(res.status).toBe(429);
      expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    }
  });
});
