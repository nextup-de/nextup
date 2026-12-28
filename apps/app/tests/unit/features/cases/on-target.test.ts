// The events of one target, and what the selectors read from them, are what reading the whole log for each case gives.
import { describe, expect, it } from "vitest";
import type { CaseEvent, EventLog, EventPayload } from "@/features/cases/events";
import { eventsOnTarget } from "@/features/cases/on-target";
import { affectedOn, commentsOn } from "@/features/cases/selectors";

let n = 0;
const ev = (type: CaseEvent["type"], target: string | null, by: string | null, payload: EventPayload = {}): CaseEvent =>
  ({ id: `e${n++}`, ts: n, day: n, type, actor: by ?? "system:mail", actorUserId: by, target, payload });
const logOf = (...events: CaseEvent[]): EventLog => ({ events, day: n });

describe("eventsOnTarget", () => {
  it("gives a target's events in log order, and none for one the log does not know", () => {
    const log = logOf(ev("case.raised", "a", "u1"), ev("day.advanced", null, "u1"), ev("case.raised", "b", "u2"), ev("case.commented", "a", "u2", { text: "x" }));
    expect(eventsOnTarget(log, "a")).toEqual(log.events.filter((e) => e.target === "a"));
    expect(eventsOnTarget(log, "b")).toEqual([log.events[2]]);
    expect(eventsOnTarget(log, "constructor")).toEqual([]);
  });

  it("knows an event once it is in the next log", () => {
    const before = logOf(ev("case.raised", "a", "u1"));
    expect(commentsOn(before, "a")).toEqual([]);
    const after: EventLog = { ...before, events: before.events.concat([ev("case.commented", "a", "u2", { text: "new" })]) };
    expect(commentsOn(after, "a").map((c) => c.text)).toEqual(["new"]);
    expect(commentsOn(before, "a")).toEqual([]);
  });
});

describe("the raisers of merged cases, read from the log", () => {
  const raises = () => ["a", "b", "c", "d"].map((id) => ev("case.raised", id, `raiser-${id}`));
  const behind = (log: EventLog, id: string) => affectedOn(log, id).map((a) => a.userId);

  it("counts each merge for the case it closed into, once", () => {
    const log = logOf(...raises(), ev("case.merged", "b", "desk", { into: "a" }), ev("case.merged", "b", "desk", { into: "a" }), ev("case.merged", "c", "desk", { into: "d" }));
    expect(behind(log, "a")).toEqual(["raiser-b"]);
    expect(behind(log, "d")).toEqual(["raiser-c"]);
    expect(behind(log, "b")).toEqual([]);
  });

  it("does not count one that was decided or withdrawn before, one into itself, or one whose raise is not in the log", () => {
    const log = logOf(...raises(), ev("case.decided", "b", "desk", { answer: "no" }), ev("case.withdrawn", "c", "raiser-c"),
      ev("case.merged", "b", "desk", { into: "a" }), ev("case.merged", "c", "desk", { into: "a" }), ev("case.merged", "a", "desk", { into: "a" }),
      ev("case.merged", "gone", "desk", { into: "a" }), ev("case.merged", "d", "desk", { into: "a" }), ev("case.decided", "d", "desk", { answer: "no" }));
    expect(behind(log, "a")).toEqual(["raiser-d"]);
  });
});
