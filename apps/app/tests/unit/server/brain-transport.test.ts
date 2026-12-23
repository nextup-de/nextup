// The budget accounting of every call to the brain, with a fake fetch and a fake ledger: what is reserved, and what the reservation becomes
// after a success, a refusal, a timeout and an error. The same on a database: tests/db/ai-reserve.test.ts.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";
import type { Estimate, Ledger, Settlement } from "@/server/agent/ledger";
import { callBrain, type BrainCall, type Counted } from "@/server/brain-transport";

const Answer = z.object({ text: z.string(), model: z.string(), tokens_in: z.number(), tokens_out: z.number() }) satisfies z.ZodType<Counted>;
type Answer = z.infer<typeof Answer>;
const GOOD: Answer = { text: "hi", model: "real-model", tokens_in: 12, tokens_out: 3 };

function ledger(over: { refuse?: boolean; settleFails?: boolean } = {}) {
  const log = { reserved: [] as { companyId: string; purpose: string; estimate: Estimate }[], after: [] as (["settle", Omit<Settlement, "latencyMs">] | ["release"] | ["keep", string])[] };
  const made: Ledger = {
    reserve: async (companyId, purpose, estimate) => {
      log.reserved.push({ companyId, purpose, estimate });
      if (over.refuse) return null;
      return {
        settle: async ({ model, tokensIn, tokensOut }) => {
          log.after.push(["settle", { model, tokensIn, tokensOut }]);
          if (over.settleFails) throw new Error("db down");
        },
        release: async () => { log.after.push(["release"]); },
        keep: async (_ms, why) => { log.after.push(["keep", why]); },
      };
    },
  };
  return { log, made };
}

const answers = (status: number, body: unknown) => vi.fn<typeof fetch>(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));
const fails = (name: string) => vi.fn<typeof fetch>(async () => { throw Object.assign(new Error("x"), { name }); });

function ask(l: Ledger, f: typeof fetch, over: Partial<BrainCall<Answer>> = {}) {
  return callBrain({
    tag: "[brain]", slug: "acme", purpose: "read", path: "/v1/read", body: { idea: "x".repeat(20) }, schema: Answer, maxOutTokens: 1500, timeoutMs: 1000,
    account: async () => ({ companyId: "c1" }), fetch: f, ledger: l, ...over,
  });
}

beforeEach(() => {
  vi.stubEnv("BRAIN_URL", "http://brain:8000/");
  vi.stubEnv("BRAIN_API_KEY", "k");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

it("success: the estimate is reserved first, then settled with what the brain reported", async () => {
  const { log, made } = ledger();
  const f = vi.fn<typeof fetch>(async () => {
    expect(log).toMatchObject({ reserved: [{ purpose: "read" }], after: [] });
    return new Response(JSON.stringify(GOOD));
  });
  expect(await ask(made, f)).toEqual(GOOD);
  expect(f.mock.calls[0][0]).toBe("http://brain:8000/v1/read");
  expect(f.mock.calls[0][1]?.headers).toMatchObject({ "x-api-key": "k", "x-timeout-ms": "1000" });
  // 31 characters of JSON, three to a token.
  expect(log.reserved).toEqual([{ companyId: "c1", purpose: "read", estimate: { model: "brain-stack", tokensIn: 11, tokensOut: 1500 } }]);
  expect(log.after).toEqual([["settle", { model: "real-model", tokensIn: 12, tokensOut: 3 }]]);
});

it("the estimate is priced as the company's own model when the request names one", async () => {
  const { log, made } = ledger();
  await ask(made, answers(200, GOOD), { body: { llm: { model: "own-model" } } });
  expect(log.reserved[0].estimate.model).toBe("own-model");
});

it("a budget that is used up: nothing is sent", async () => {
  const { log, made } = ledger({ refuse: true });
  const f = answers(200, GOOD);
  expect(await ask(made, f)).toBeNull();
  expect(f).not.toHaveBeenCalled();
  expect(log.after).toEqual([]);
});

it("refused by the brain before a model ran (a 4xx without counts): released, nothing was billed", async () => {
  const { log, made } = ledger();
  expect(await ask(made, answers(422, { detail: "bad request" }))).toBeNull();
  expect(log.after).toEqual([["release"]]);
});

it.each([
  ["a timeout", fails("TimeoutError"), "timeout"],
  ["a caller who left", fails("AbortError"), "timeout"],
  ["a lost connection", fails("TypeError"), "disconnect"],
  ["a 5xx without counts", answers(503, { detail: "overloaded" }), "server-error"],
  ["an answer that is not JSON", answers(200, "<html>"), "unreadable"],
  ["an answer of the wrong shape", answers(200, { unexpected: true }), "unreadable"],
])("%s: the usage is unknown, so the estimate stays counted", async (_n, f, why) => {
  const { log, made } = ledger();
  expect(await ask(made, f)).toBeNull();
  expect(log.after).toEqual([["keep", why]]);
});

it.each([
  ["a 5xx", 500], ["a 4xx", 429], ["an invalid answer", 200],
])("%s that carries counts is settled with them: the model ran", async (_n, status) => {
  const { log, made } = ledger();
  expect(await ask(made, answers(status, { model: "real-model", tokens_in: 80, tokens_out: 20 }))).toBeNull();
  expect(log.after).toEqual([["settle", { model: "real-model", tokensIn: 80, tokensOut: 20 }]]);
});

it("an answer whose usage cannot be stored is still the answer", async () => {
  expect(await ask(ledger({ settleFails: true }).made, answers(200, GOOD))).toEqual(GOOD);
});

it("really stops waiting after timeoutMs", async () => {
  const { log, made } = ledger();
  const hangs: typeof fetch = (_url, init) => new Promise((_ok, no) => init?.signal?.addEventListener("abort", () => no(init.signal?.reason)));
  expect(await ask(made, hangs, { timeoutMs: 20 })).toBeNull();
  expect(log.after).toEqual([["keep", "timeout"]]);
});

it("without a database nothing is reserved; without the company or the brain's address nothing is sent", async () => {
  const { log, made } = ledger();
  expect(await ask(made, answers(200, GOOD), { account: async () => "uncounted" })).toEqual(GOOD);
  const f = answers(200, GOOD);
  expect(await ask(made, f, { account: async () => null })).toBeNull();
  vi.stubEnv("BRAIN_URL", "");
  expect(await ask(made, f)).toBeNull();
  expect(f).not.toHaveBeenCalled();
  expect(log.reserved).toEqual([]);
});
