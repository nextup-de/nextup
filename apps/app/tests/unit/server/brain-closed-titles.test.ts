// A case whose raiser chose who sees it (private, or picked people) stays inside the app: its title is in no request to a
// model, neither when somebody publishes an idea nor in the studio, not even for someone who may open the case.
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

import { askBrain, askBrainRead } from "@/server/brain";
import { loadIdeaCompany } from "@/server/ideas";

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

it("the studio leaves them out too, though the author may open them", async () => {
  const company = await loadIdeaCompany("acme", null);
  const [first] = company.cases;
  const cases = [{ ...first, id: "x1", title: "Hidden from everyone", closed: true }, { ...first, id: "x3", title: "Shown to all", closed: false }];
  const input = { idea, affected: 0, attachments: 0, skip: [], previous: null, company: { ...company, cases }, locale: "en" as const };
  await askBrainRead(gate, "acme", input, policy, undefined, { key: "sk", fetch: fetchFake });
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain("Shown to all");
  expect(sent[0]).not.toContain("Hidden from everyone");
});
