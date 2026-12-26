// The form check in front of the event log (payload-shape.ts): it knows every event the app has written, and refuses a wrong form.
import { describe, expect, it } from "vitest";
import { wellFormed } from "@/features/cases/payload-shape";
import { reduce } from "@/features/cases/reducer";
import { LOCAL_SEED } from "@/features/demo";
import { sampleProjectEvents } from "@/features/demo/sample-project";
import { storable } from "@/server/actions/append/storable";
import { REPLAY_ROWS } from "../../helpers/events-replay";

const seedEvents = [...LOCAL_SEED.cases, ...LOCAL_SEED.ideas, ...(LOCAL_SEED.projects ?? [])].flatMap((r) => r.seedEvents ?? []);

describe("what the app writes", () => {
  it("passes: the demo's history, the recorded log of every app type, and the sample projects", () => {
    const events = [...seedEvents, ...REPLAY_ROWS, ...[0, 1, 2, 3].flatMap((n) => sampleProjectEvents(n, String(n), { userId: "u1", name: "Kai" }).events)];
    expect(events.length).toBeGreaterThan(100);
    expect(events.filter((e) => !wellFormed(e.payload ?? {})).map((e) => [e.type, e.payload])).toEqual([]);
  });
  it("passes with a field nobody knows, and with a field that is left out", () => {
    expect(wellFormed({ text: "hi", later: { a: 1 }, title: undefined })).toBe(true);
  });
});

describe("a wrong form", () => {
  it.each([
    { title: 5 }, { text: ["a"] }, { body: { a: 1 } }, { by: "1" }, { on: "yes" }, { team: "Kai" }, { team: [1] }, { proposal: "x" },
    { tools: [null] }, { fields: [{ id: "f" }] }, { openSteps: [{}] }, { answers: { a: 1 } }, { step: "x" }, { impact: { savingEurPerYear: "1" } },
  ])("%j is refused", (payload) => {
    expect(wellFormed(payload)).toBe(false);
  });
});

it("an event of the right form that the reducer cannot replay is refused too, and the log stays as it was", () => {
  const log = { events: [], day: 0 };
  const ev = { id: "e1", type: "case.commented" as const, target: LOCAL_SEED.cases[0].id, actor: "Kai", actorUserId: null, payload: { text: "hi" } };
  expect(storable(LOCAL_SEED, log, ev)).toBe(true);
  expect(storable(LOCAL_SEED, log, { ...ev, get type(): "case.commented" { throw new Error("unreadable"); } })).toBe(false);
  expect(log.events).toEqual([]);
  expect(() => reduce(LOCAL_SEED, log)).not.toThrow();
});
