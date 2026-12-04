// "Back from …" (features/cases/back.ts): the raiser's last move back to the desk, read from the history.
import { describe, expect, it } from "vitest";
import { backFrom } from "@/features/cases/back";
import type { State } from "@/features/cases/reducer";
import { ev, raised, stateOf } from "@/features/projects/project-fixture";

const DAY = 20;
const kase = (s: State) => s.cases.find((c) => c.id === "c_a")!;
const no = ev("case.decided", "T. Vogel", "c_a", { answer: "no", reason: "The budget is spent.", changeIf: "A cheaper way" }, 14);
const revise = (body: string, day: number, title?: string) => ev("case.revised", "J. Schmidt", "c_a", { body, ...(title ? { title } : {}) }, day);
const resent = ev("case.reopened", "J. Schmidt", "c_a", { why: "resent" }, 16);

describe("BACK from the raiser", () => {
  it("nothing before the raiser moved back", () => {
    expect(backFrom(kase(stateOf([raised()], DAY)))).toBeNull();
    expect(backFrom(kase(stateOf([raised(), ev("case.asked", "T. Vogel", "c_a", { text: "Which line?" }, 12)], DAY)))).toBeNull();
  });

  it("an answer to a send back, with the text rewritten since the desk asked", () => {
    const asked = ev("case.asked", "T. Vogel", "c_a", { text: "Which line?" }, 12);
    const c = kase(stateOf([raised(), revise("Old text", 11), asked, revise("New text, line 2 too", 13), ev("case.answered", "J. Schmidt", "c_a", { text: "Line 2 as well." }, 13)], DAY));
    const b = backFrom(c)!;
    expect([b.kind, b.by, b.text, b.day]).toEqual(["answered", "J. Schmidt", "Line 2 as well.", 13]);
    expect([b.before?.body, b.now.body]).toEqual(["Old text", "New text, line 2 too"]);
    expect(b.changed).toEqual({ title: false, body: true });
  });

  it("an idea sent again after a no, with its new title; an answer with nothing rewritten has no before", () => {
    const b = backFrom(kase(stateOf([raised(), no, revise("Cheaper: reuse the old terminal", 15, "Reuse the old terminal"), resent], DAY)))!;
    expect([b.kind, b.text, b.changed.title, b.changed.body]).toEqual(["resent", null, true, true]);
    const asked = ev("case.asked", "T. Vogel", "c_a", { text: "Which line?" }, 12);
    const plain = backFrom(kase(stateOf([raised(), asked, ev("case.answered", "J. Schmidt", "c_a", { text: "Line 3." }, 13)], DAY)))!;
    expect([plain.before, plain.changed]).toEqual([null, { title: false, body: false }]);
  });

  it("gone once the desk asks again or decides", () => {
    const asked = ev("case.asked", "T. Vogel", "c_a", { text: "Which line?" }, 12);
    const answered = ev("case.answered", "J. Schmidt", "c_a", { text: "Line 3." }, 13);
    expect(backFrom(kase(stateOf([raised(), asked, answered, ev("case.asked", "T. Vogel", "c_a", { text: "And the cost?" }, 14)], DAY)))).toBeNull();
    expect(backFrom(kase(stateOf([raised(), no, resent, ev("case.decided", "T. Vogel", "c_a", { answer: "yes" }, 17)], DAY)))).toBeNull();
  });
});
