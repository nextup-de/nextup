// A case whose raiser chose who sees it (private, or picked people) stays inside the app: when somebody else
// publishes an idea, its title is not in the request to the model. The studio is tested in tests/db/ideas-turn.test.ts.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { aiGate } from "@/features/ai/gate";
import type { AiSettings } from "@/features/ai/settings";

vi.mock("@/server/ideas", async (original) => {
  const real = await original<typeof import("@/server/ideas")>();
  return {
    ...real,
    loadCompanyLog: async (slug: string) => {
      const co = await real.loadCompanyLog(slug);
      const as = (id: string, title: string, visibility?: string) => ({ ...co.state.cases[0], id, title, history: [{ type: "case.raised", payload: visibility ? { visibility } : {} }] });
      const more = [as("x1", "Hidden from everyone", "private"), as("x2", "For two people only", "custom"), as("x3", "Shown to all", "everyone"), as("x4", "Nothing chosen")];
      return { ...co, state: { ...co.state, cases: [...co.state.cases, ...more] } };
    },
  };
});

import { askBrain } from "@/server/brain";

const settings: AiSettings = { choice: "openai-compatible", region: "eu-central-1", model: "m", endpoint: "https://llm.example/v1", deployment: null };
const gate = aiGate({ stage: "demo", hasDatabase: true, dpaSignedAt: new Date("2026-10-01"), assistantOn: true, aiRouting: true, budget: null, settings, purpose: "routing" });
const policy = { patterns: [], ceiling: "confidential" as const };
const idea = { title: "Gauge reads off", body: "The gauge at station 7 reads off." };

let sent: string[] = [];
const fetchFake = (async (_url: unknown, init?: RequestInit) => {
  sent.push(String(init?.body));
  return new Response("{}", { status: 200 });
}) as typeof fetch;

beforeEach(() => { sent = []; vi.stubEnv("BRAIN_URL", "http://brain:8000"); vi.stubEnv("BRAIN_API_KEY", "k"); });
afterEach(() => vi.unstubAllEnvs());

it("publishing an idea sends the titles of open cases only", async () => {
  await askBrain(gate, "acme", idea, policy, { key: "sk", fetch: fetchFake });
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain("Shown to all");
  expect(sent[0]).toContain("Nothing chosen");
  expect(sent[0]).not.toContain("Hidden from everyone");
  expect(sent[0]).not.toContain("For two people only");
});
