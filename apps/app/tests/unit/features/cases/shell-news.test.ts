// The news of one write (features/cases/shell-news.ts): the difference of two parts, and what the browser has with it.
import { describe, expect, it } from "vitest";
import type { CaseEvent } from "@/features/cases/events";
import { changesBetween, withNews, type ShellPart } from "@/features/cases/shell-news";
import { EMPTY_SEED } from "@/features/company/empty";

const event = (id: string, text = "x"): CaseEvent => ({ id, ts: 0, day: 1, type: "case.commented", actor: "A", target: "c", payload: { text } });
const part = (events: CaseEvent[], more: Partial<ShellPart> = {}): ShellPart => ({ events, cases: [], projects: [], facts: { lineCases: [], ruleApprovals: {} }, ...more });

describe("changesBetween and withNews", () => {
  it("adds what is new at the end and puts what looks different in its place", () => {
    const news = changesBetween(part([event("1"), event("2")]), part([event("1"), event("2", "now by name"), event("3")]))!;
    expect(news.added.map((e) => e.id)).toEqual(["3"]);
    expect(news.changed.map((e) => e.id)).toEqual(["2"]);
    const { log, seed } = withNews({ events: [event("0"), event("1"), event("2"), event("9")], day: 4 }, EMPTY_SEED, news);
    expect(log).toEqual({ events: [event("0"), event("1"), event("2", "now by name"), event("9"), event("3")], day: 4 });
    expect(seed).toBe(EMPTY_SEED); // nothing in the seed changed: nothing that hangs on it is worked out again
  });

  it("says nothing when an event or a seed row is gone", () => {
    expect(changesBetween(part([event("1"), event("2")]), part([event("1")]))).toBeNull();
    const row = { id: "c", from: "A" } as ShellPart["cases"][number];
    expect(changesBetween(part([], { cases: [row] }), part([]))).toBeNull();
    expect(changesBetween(part([]), part([], { cases: [row] }))).toBeNull();
  });

  it("replaces the facts of the cases it is about and leaves the others", () => {
    const had = { lineCases: ["a", "b"], ruleApprovals: { a: [], b: [] } };
    const news = changesBetween(part([], { facts: { lineCases: ["b"], ruleApprovals: { b: [] } } }), part([], { facts: { lineCases: ["c"], ruleApprovals: {} } }))!;
    expect(withNews({ events: [], day: 0 }, { ...EMPTY_SEED, viewerFacts: had }, news).seed.viewerFacts).toEqual({ lineCases: ["a", "c"], ruleApprovals: { a: [] } });
  });
});
