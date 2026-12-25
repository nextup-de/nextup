// The routes that take a body without an API token stop reading a chunked one at their limit. A chunked body declares
// no length, so only counting what arrives stops it.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "203.0.113.9" }), cookies: async () => ({ get: () => undefined }) }));

import { POST as postAssist } from "@/app/api/[company]/assist/route";
import { POST as postIdeaTurn } from "@/app/api/[company]/ideas/turn/route";
import { POST as postRelay } from "@/app/api/[company]/ingest/[...path]/route";
import { POST as postJira } from "@/app/api/[company]/integrations/jira/webhook/route";
import { POST as postTeams } from "@/app/api/[company]/teams/messages/route";
import { POST as postClientError } from "@/app/api/client-errors/route";
import { POST as postPilot } from "@/app/api/pilot-requests/route";
import { CLIENT_REPORT_MAX_BYTES } from "@/features/errors";
import { getDb } from "@/lib/db/client";
import { MAX_WEBHOOK_BODY } from "@/server/jira/webhook";
import { BODY_MAX } from "@/server/request-body";

const db = getDb();
const SLUG = "body-limits";
const ctx = { params: Promise.resolve({ company: SLUG }) };
const CHUNK = 4096;
const upstream = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response("{}"));

/** Valid JSON of `size` bytes in chunks and without a length; `pulled` counts the chunks the route asked for. */
function chunked(size: number, headers: Record<string, string> = {}) {
  const bytes = new TextEncoder().encode(JSON.stringify({ pad: "x".repeat(size - 10) }));
  const seen = { pulled: 0 };
  const body = new ReadableStream<Uint8Array>({
    pull(c) {
      const at = seen.pulled++ * CHUNK;
      if (at >= bytes.length) c.close();
      else c.enqueue(bytes.slice(at, at + CHUNK));
    },
  });
  const init = { method: "POST", body, headers: { "content-type": "application/json", ...headers }, duplex: "half" };
  return { request: new Request("http://localhost:3000/api", init as RequestInit), seen };
}

type Route = { name: string; max: number; headers?: Record<string, string>; post: (r: Request) => Promise<Response>; under: number };
const ROUTES: Route[] = [
  { name: "the Jira webhook", max: MAX_WEBHOOK_BODY, post: (r) => postJira(r, ctx), under: 404 },
  { name: "Teams messages", max: 256 * 1024, post: (r) => postTeams(r, ctx), under: 503 },
  { name: "an idea turn", max: BODY_MAX.ideaTurn, post: (r) => postIdeaTurn(r, ctx), under: 400 },
  { name: "the assistant", max: BODY_MAX.assist, post: (r) => postAssist(r, ctx), under: 400 },
  { name: "browser errors", max: CLIENT_REPORT_MAX_BYTES, headers: { "sec-fetch-site": "same-origin" }, post: postClientError, under: 400 },
  { name: "the analytics relay", max: BODY_MAX.relay, post: (r) => postRelay(r, { params: Promise.resolve({ company: SLUG, path: ["e"] }) }), under: 200 },
  { name: "pilot requests", max: BODY_MAX.pilot, headers: { authorization: "Bearer intake" }, post: postPilot, under: 422 },
];

beforeAll(async () => {
  vi.stubEnv("PILOT_INTAKE_TOKEN", "intake");
  vi.stubEnv("AUTH_SECRET", "");
  vi.stubEnv("POSTHOG_KEY", "phc_test");
  vi.stubGlobal("fetch", upstream); // PostHog, which the relay asks
  await db.company.deleteMany({ where: { slug: SLUG } });
  await db.company.create({ data: { slug: SLUG, name: "Limits", seedJson: {} } });
});
beforeEach(async () => {
  await db.rateCounter.deleteMany({});
});
afterAll(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await db.rateCounter.deleteMany({});
  await db.company.deleteMany({ where: { slug: SLUG } });
  await db.$disconnect();
});

describe.each(ROUTES)("a chunked body to $name", ({ max, headers, post, under }) => {
  it("over the limit is a 413 and the rest is not read", async () => {
    const { request, seen } = chunked(max * 3, headers);
    expect((await post(request)).status).toBe(413);
    expect(seen.pulled).toBeLessThanOrEqual(Math.floor(max / CHUNK) + 3);
  });

  it("under the limit is read and answered as before", async () => {
    expect((await post(chunked(max - 100, headers).request)).status).toBe(under);
  });
});

it("the analytics relay passes a compressed body on byte for byte, and nothing of one over the limit", async () => {
  const bytes = Uint8Array.from({ length: 3000 }, (_, i) => (i * 7) % 256); // no valid text
  const relay = (body: BodyInit) =>
    postRelay(new Request("http://localhost:3000/api", { method: "POST", body, headers: { "content-type": "text/plain" } }), { params: Promise.resolve({ company: SLUG, path: ["s"] }) });
  upstream.mockClear();
  expect((await relay(bytes)).status).toBe(200);
  expect(Buffer.from(upstream.mock.calls[0][1].body as Uint8Array).equals(Buffer.from(bytes))).toBe(true);
  upstream.mockClear();
  expect((await relay(new Uint8Array(BODY_MAX.relay + 1))).status).toBe(413);
  expect(upstream).not.toHaveBeenCalled();
});
