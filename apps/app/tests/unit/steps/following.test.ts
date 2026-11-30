// The Inbox's Following tab (features/inbox/following.ts): the ideas where I added a step that still waits on someone else.
import { describe, expect, it } from "vitest";
import type { CaseEvent } from "@/features/cases/events";
import { followingOf } from "@/features/inbox/following";
import { ev, raised, stateOf } from "@/features/projects/project-fixture";

const DAY = 20;
const step = (id: string, by: string, to: string, day = 12, kind = "check"): CaseEvent =>
  ({ ...ev("case.step.added", by, "c_a", { stepKind: kind as never, title: "Which line?", toUserId: to, to }, day), id });
const rows = (events: CaseEvent[], userId: string) => followingOf(stateOf(events, DAY), userId, events);

describe("STEPS Following", () => {
  it("lists an idea once, with the oldest of my steps that waits on someone else and how long it has waited", () => {
    const log = [raised(), step("st_1", "T. Vogel", "u_ci", 12), step("st_2", "T. Vogel", "u_hs", 14), ev("case.step.answered", "H. Sander", "c_a", { stepId: "st_2", stepAnswer: "done" }, 15)];
    const r = rows(log, "u_tv");
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ caseId: "c_a", done: 1, total: 2, waiting: { days: DAY - 12 } });
    expect(r[0].waiting.step.id).toBe("st_1");
    expect(rows(log, "u_ci"), "the person asked does not follow it, they answer it").toEqual([]);
  });

  it("shows the latest chat line someone else wrote, not my own", () => {
    const log = [raised(), step("st_1", "T. Vogel", "u_ci"),
      ev("case.commented", "C. Ilg", "c_a", { text: "Line 3 or 4?", stepId: "st_1" }, 13),
      ev("case.commented", "T. Vogel", "c_a", { text: "Line 3", stepId: "st_1" }, 14)];
    expect(rows(log, "u_tv")[0].said).toMatchObject({ by: "C. Ilg", text: "Line 3 or 4?", day: 13 });
  });

  it("drops the idea once nothing of mine waits, or it is decided", () => {
    const base = [raised(), step("st_1", "T. Vogel", "u_ci")];
    expect(rows([...base, ev("case.step.answered", "C. Ilg", "c_a", { stepId: "st_1", stepAnswer: "done" }, 13)], "u_tv")).toEqual([]);
    expect(rows([...base, ev("case.decided", "T. Vogel", "c_a", { answer: "no", reason: "x".repeat(60), changeIf: "y" }, 13)], "u_tv")).toEqual([]);
  });
});
