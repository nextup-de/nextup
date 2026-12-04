// The Inbox's `step` items (features/inbox/sources/steps.ts): the person a step before the desk's yes asks finds it in their Inbox until they answer.
import { describe, expect, it } from "vitest";
import { meFor } from "@/features/auth/identity";
import type { CaseEvent } from "@/features/cases/events";
import { STEP_REMIND_DAYS } from "@/features/cases/steps";
import { stepItems } from "@/features/inbox/sources/steps";
import { ev, raised, SEATS, stateOf } from "@/features/projects/project-fixture";

const DAY = 20;
const step = (id: string, kind: string, to: string, day = 12): CaseEvent =>
  ({ ...ev("case.step.added", "T. Vogel", "c_a", { stepKind: kind as never, title: "x", toUserId: to, to }, day), id });
const items = (events: CaseEvent[], userId: string) =>
  stepItems({ state: stateOf(events, DAY), me: meFor(userId, SEATS), seats: SEATS, today: DAY, demo: false, flags: { projects: true, discussion: false } });

describe("STEPS in the Inbox", () => {
  it("gives the asked person one item per open step: an approval to confirm, anything else as their part, due on the reminder day", () => {
    const log = [raised(), step("st_a", "approval", "u_hs"), step("st_c", "check", "u_hs", 13)];
    expect(items(log, "u_hs").map((i) => [i.id, i.ask, i.kind, i.href, i.dueDay])).toEqual([
      ["step:st_a", "confirm", "step", "/idea?id=c_a", 12 + STEP_REMIND_DAYS],
      ["step:st_c", "part", "step", "/idea?id=c_a", 13 + STEP_REMIND_DAYS],
    ]);
    expect(items(log, "u_ci")).toEqual([]);
  });

  it("drops the item once answered, removed or the idea decided", () => {
    const base = [raised(), step("st_a", "check", "u_hs")];
    expect(items([...base, ev("case.step.answered", "H. Sander", "c_a", { stepId: "st_a", stepAnswer: "done" }, 13)], "u_hs")).toEqual([]);
    expect(items([...base, ev("case.step.removed", "T. Vogel", "c_a", { stepId: "st_a" }, 13)], "u_hs")).toEqual([]);
    expect(items([...base, ev("case.decided", "T. Vogel", "c_a", { answer: "no", reason: "x".repeat(60), changeIf: "y" }, 13)], "u_hs")).toEqual([]);
  });
});
