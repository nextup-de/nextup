// The NextUp AI panel on an idea's page (Kevin, 4 Dec 2026): the assistant in idea mode. The idea goes to the model redacted and
// inside the system prompt, an idea marked above the ceiling is not sent, and the mock answers from the idea's own gaps.
import { describe, expect, it } from "vitest";
import { SEED } from "@/features/demo/seed";
import { DEMO_GOALS } from "@/features/demo/structure";
import { companyBrief, rowsFromSeed } from "@/features/knowledge";
import { assist, type Provider, type ProviderRun } from "@/features/assist";
import { gapsOf, ideaBrief, standsOf } from "@/features/assist/idea";
import { mockProvider } from "@/features/assist/mock";
import { ASSIST_PROMPT_VERSION, buildSystem } from "@/features/assist/prompt";
import type { ToolContext } from "@/features/assist/tools";
import { reduce } from "@/features/cases/reducer";

const counter = () => { let n = 0; return () => "id" + ++n; };
const knowledge = rowsFromSeed(SEED, DEMO_GOALS, counter());
const people = SEED.people.map((p) => ({ name: p.name, role: p.role }));
const ctx: ToolContext = { knowledge, profile: null, ceiling: "internal", searchDocuments: async () => [] };
const prompt = { companyName: "Acme", brief: companyBrief(knowledge, null), rules: "" };

const spy = (): Provider & { runs: ProviderRun[] } => {
  const runs: ProviderRun[] = [];
  return { id: "mock", runs, async run(r) { runs.push(r); r.onText("Fine."); return { text: "Fine.", model: "spy", tokensIn: 0, tokensOut: 0 }; } };
};

describe("ideaBrief", () => {
  const state = reduce(SEED, { events: [], day: 0 });
  const c = state.cases[0];
  it("states the idea, where it stands and what it lacks, with no person's name", () => {
    const b = ideaBrief(c);
    expect(b).toContain("Title: " + c.title);
    expect(standsOf(b)).not.toBeNull();
    for (const p of [c.from, c.assignee].filter(Boolean)) expect(b).not.toContain(p);
  });
  it("reads its gaps back out", () => {
    expect(gapsOf("Title: X\nStill missing: a; b")).toEqual(["a", "b"]);
    expect(gapsOf("Title: X")).toEqual([]);
  });
});

describe("idea mode", () => {
  it("puts the redacted idea into the system prompt and bumps the prompt version", async () => {
    const p = spy();
    const name = people[0].name;
    await assist({ question: "What is missing?", history: [], idea: `Title: Sheet\nWhat it says: ${name} types it twice, mail x.y@firma.de`, ctx, prompt, redaction: { people }, provider: p });
    const sys = p.runs[0].system;
    expect(sys).toContain("The idea the employee has open:");
    expect(sys).toContain("Title: Sheet");
    expect(sys).not.toContain(name);
    expect(sys).not.toContain("x.y@firma.de");
    expect(p.runs[0].idea).not.toContain(name);
    expect(ASSIST_PROMPT_VERSION).toBe("assist-v5");
  });

  it("without an idea, the prompt is the raise assistant's", () => {
    const sys = buildSystem({ ...prompt, ceiling: "internal" });
    expect(sys).not.toContain("The idea the employee has open");
  });

  it("does not send an idea marked above the ceiling", async () => {
    const p = spy();
    const out = await assist({ question: "Sum it up", history: [], idea: "Title: X\nWhat it says: STRENG VERTRAULICH plans", ctx, prompt, redaction: { people }, provider: p });
    expect(out.blocked).toBe(true);
    expect(p.runs).toHaveLength(0);
  });

  it("the mock answers from where the idea stands and its gaps", async () => {
    const out = await assist({ question: "What is still missing for a yes?", history: [], idea: "Title: X\nWhere it stands: on the team lead's desk\nStill missing: why it matters today", ctx, prompt, redaction: { people }, provider: mockProvider });
    expect(out.blocked).toBe(false);
    if (!out.blocked) {
      expect(out.answer.text).toContain("on the team lead's desk");
      expect(out.answer.text).toContain("why it matters today");
    }
  });
});
