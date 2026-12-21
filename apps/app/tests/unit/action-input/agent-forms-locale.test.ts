// Every server action refuses input of the wrong shape before it reads the session or the database
// (server/actions/input.ts). One case per action file: agent, agent-hint, agent-plan, forms, locale. An action
// whose result has no `{ ok: false, error }` refuses with the value it already returns for nothing to say.
import { describe, expect, it, vi } from "vitest";
import { createT } from "@/i18n";

// The language comes from the request's cookie; outside a request the test names it.
vi.mock("@/i18n/server", () => ({ getLocale: async () => "en", getT: async () => createT("en") }));

const { acceptSuggestionAction, dismissSuggestionAction, loadSuggestionTextsAction, switchAgentAction } = await import("@/server/actions/agent");
const { reasonHintAction, reasonHintAvailableAction } = await import("@/server/actions/agent-hint");
const { loadPlanAction, requestPlanAction } = await import("@/server/actions/agent-plan");
const { answerFormAction } = await import("@/server/actions/forms");
const { setLocale } = await import("@/server/actions/locale");

const refused = { ok: false, error: createT("en")("errors.badInput") };
// What a hand-made call can send that the screens never do.
const notText = 42 as unknown as string;
const notFlag = "on" as unknown as boolean;

describe("agent, forms and locale actions refuse input of the wrong shape", () => {
  it("agent", async () => {
    expect(await switchAgentAction("acme", "p1", notFlag)).toEqual(refused);
    expect(await acceptSuggestionAction("acme", "s1", notText)).toEqual(refused);
    expect(await dismissSuggestionAction("acme", notText)).toEqual(refused);
    expect(await loadSuggestionTextsAction(notText, "p1")).toEqual(refused);
  });

  it("agent-hint", async () => {
    expect(await reasonHintAvailableAction("acme", notText)).toBe(false);
    expect(await reasonHintAction("acme", "c1", "cost", notText)).toBeNull();
  });

  it("agent-plan", async () => {
    expect(await requestPlanAction("acme", "c1", notText)).toEqual({ ok: false, key: "planNone" });
    expect(await loadPlanAction(notText, "c1")).toBeNull();
  });

  it("forms", async () => {
    const input = { formId: "f1", formRev: "1", answers: {} } as unknown as Parameters<typeof answerFormAction>[0];
    expect(await answerFormAction(input)).toEqual(refused);
  });

  it("locale", async () => {
    expect(await setLocale(notText)).toEqual(refused);
  });
});
