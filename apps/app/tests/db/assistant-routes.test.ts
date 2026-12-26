// The two routes that answer with an assistant, POST /api/[company]/assist and /ideas/turn, before and around the answer:
// what they refuse, in which order, with which words and status, and what their stream looks like.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { toSeedJson } from "@/features/company/parse";
import { SEED } from "@/features/demo/seed";
import type { AssistArgs, AssistOutcome } from "@/features/assist";
import type { Viewer } from "@/features/auth/session";

const mocks = vi.hoisted(() => ({ viewer: null as Viewer | null, assist: null as ((a: AssistArgs) => Promise<AssistOutcome>) | null }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-real-ip": "203.0.113.77" }), cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/features/auth/session", async (orig) => ({ ...(await orig<typeof import("@/features/auth/session")>()), getViewerFor: async () => mocks.viewer }));
vi.mock("@/features/assist", async (orig) => {
  const real = await orig<typeof import("@/features/assist")>();
  return { ...real, assist: (a: AssistArgs) => (mocks.assist ? mocks.assist(a) : real.assist(a)) };
});

import { POST as postAssist } from "@/app/api/[company]/assist/route";
import { POST as postIdeaTurn } from "@/app/api/[company]/ideas/turn/route";
import { getDb } from "@/lib/db/client";
import { BODY_MAX } from "@/server/request-body";
import { RULES, throttle } from "@/server/throttle";

const db = getDb();
const SLUG = "assistant-routes";
let companyId = "";
let userId = "";

type Sent = { slug?: string; body?: string; signal?: AbortSignal };
const send = (post: typeof postAssist, { slug = SLUG, body = "{}", signal }: Sent = {}) =>
  post(new Request("http://app.test/api", { method: "POST", headers: { "content-type": "application/json" }, body, signal }), { params: Promise.resolve({ company: slug }) });
const signIn = () => (mocks.viewer = { userId, companyId, companySlug: SLUG, name: "Mia", handle: null, role: "leader", epoch: 0, issuedAt: 0 });

beforeAll(async () => {
  process.env.AUTH_SECRET ??= "assistant-routes-secret-0123456789abcdef";
  await db.company.deleteMany({ where: { slug: SLUG } });
  companyId = (await db.company.create({ data: { openedAt: new Date(), slug: SLUG, name: "Routes", stage: "demo", seedJson: toSeedJson(SEED) as object } })).id;
  userId = (await db.user.create({ data: { companyId, name: "Mia", email: "mia@routes.example", role: "leader" } })).id;
});
beforeEach(async () => {
  mocks.viewer = null;
  mocks.assist = null;
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  await db.rateCounter.deleteMany({});
  await db.company.update({ where: { id: companyId }, data: { stage: "demo" } });
});
afterAll(async () => {
  await db.company.deleteMany({ where: { slug: SLUG } });
  await db.$disconnect();
});

const ROUTES = [
  { name: "the assistant", post: postAssist, bucket: "assistAsk", all: "assistAskAll", max: BODY_MAX.assist, tooLong: "This question is too long.", unreadable: "Ask a question of a few words." },
  { name: "an idea turn", post: postIdeaTurn, bucket: "ideaTurn", all: "ideaTurnAll", max: BODY_MAX.ideaTurn, tooLong: "This message is too long.", unreadable: "Write a few words about the idea." },
] as const;

describe.each(ROUTES)("$name", ({ post, bucket, all, max, tooLong, unreadable }) => {
  const huge = JSON.stringify({ pad: "x".repeat(max) });
  const refusal = async (sent?: Sent) => {
    const res = await send(post, sent);
    return [res.status, await res.json()];
  };

  it("refuses an unknown company, then no session, then too many tries, then the body", async () => {
    expect(await refusal({ slug: "no-such-company", body: huge })).toEqual([404, { error: "Unknown company." }]);
    expect(await refusal({ body: huge })).toEqual([401, { error: "Sign in first." }]);
    signIn();
    expect(await refusal({ body: huge })).toEqual([413, { error: tooLong }]);
    expect(await refusal({ body: "not json" })).toEqual([400, { error: unreadable }]);
    expect(await refusal({ body: "{}" })).toEqual([400, { error: unreadable }]);
    // A refused body counts as a try: three so far, for the person and for the company.
    const counted = async (key: string) => (await db.rateCounter.findMany({ where: { key: { startsWith: key } } })).length;
    expect([await counted(`${bucket}|${SLUG}:${userId}`), await counted(`${all}|${SLUG}`)]).toEqual([1, 1]);
    for (let i = 3; i < RULES[bucket].limit; i++) await throttle(bucket, `${SLUG}:${userId}`);
    const [status, body] = await refusal({ body: huge });
    expect(status).toBe(429);
    expect(body).toEqual({ error: expect.stringMatching(/too many/i) });
  });
});

it("the assistant says why it is off, after the idea it is asked about was found", async () => {
  signIn();
  await db.company.update({ where: { id: companyId }, data: { stage: "pilot" } });
  const ask = (more: object = {}) => send(postAssist, { body: JSON.stringify({ question: "What may I spend?", sessionId: "session-1234", ...more }) });
  const closed = await ask();
  expect([closed.status, await closed.json()]).toEqual([403, { error: "AI is switched off for this company.", off: true }]);
  const idea = await ask({ caseId: "no-such-idea" });
  expect([idea.status, await idea.json()]).toEqual([404, { error: "This idea is not open to you." }]);
});

describe("the streams", () => {
  const HEADERS = { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" };

  it("the assistant that fails says so in one event and closes", async () => {
    signIn();
    mocks.assist = async (a) => {
      a.onChecked?.({ text: "So far", cited: [] } as unknown as Parameters<NonNullable<AssistArgs["onChecked"]>>[0]);
      throw new Error("model gone");
    };
    const res = await send(postAssist, { body: JSON.stringify({ question: "What may I spend?", sessionId: "session-1234" }) });
    expect(res.status).toBe(200);
    expect(Object.fromEntries(res.headers)).toMatchObject(HEADERS);
    expect(await res.text()).toBe(
      'event: text\ndata: {"text":"So far","sources":[]}\n\n' +
      'event: error\ndata: {"message":"The assistant could not answer just now. You can still raise it."}\n\n',
    );
  });

  it("the assistant stops when the reader leaves", async () => {
    signIn();
    const stopped = new Promise<void>((done) => {
      mocks.assist = (a) => new Promise((_, reject) => {
        a.onChecked?.({ text: "So far", cited: [] } as unknown as Parameters<NonNullable<AssistArgs["onChecked"]>>[0]);
        a.signal?.addEventListener("abort", () => { reject(new Error("left")); done(); });
      });
    });
    const res = await send(postAssist, { body: JSON.stringify({ question: "What may I spend?", sessionId: "session-1234" }) });
    const reader = res.body!.getReader();
    await reader.read();
    await reader.cancel();
    await stopped;
  });

  it("an idea turn needs a draft in server mode", async () => {
    signIn();
    const res = await send(postIdeaTurn, { body: JSON.stringify({ text: "Free water on every desk" }) });
    expect([res.status, await res.json()]).toEqual([400, { error: "No draft." }]);
  });
});
