// A person's notice settings in three rows (features/notify/rows.ts; Paper "Notifications · interactions" 5): which row a notice belongs to,
// and the channels the person chose for it - none chosen keeps today's delivery.
import { describe, expect, it } from "vitest";
import { chosenChannels, rowOf, viaKey } from "@/features/notify/rows";

describe("notice rows", () => {
  it("sorts the notices into asks, moves and explore", () => {
    expect(["raised", "reminder.step", "loop.case.asked", "loop.case.commented"].map(rowOf)).toEqual(["asks", "asks", "asks", "asks"]);
    expect(["loop.case.decided", "loop.case.following", "loop.project.started"].map(rowOf)).toEqual(["moves", "moves", "moves"]);
    expect(rowOf("loop.case.explore")).toBe("explore");
  });
  it("no choice for the row keeps today's delivery; a choice picks Teams, mail, both or only the bell", () => {
    expect(chosenChannels("loop.case.decided", [], true)).toBeNull();
    expect(chosenChannels("loop.case.decided", [{ template: viaKey("mail", "moves"), on: true }], true)).toEqual(["teams", "mail"]);
    expect(chosenChannels("loop.case.decided", [{ template: viaKey("teams", "moves"), on: false }], true)).toEqual([]);
    expect(chosenChannels("loop.case.asked", [{ template: viaKey("teams", "asks"), on: true }], false), "Teams that cannot reach the person is mail").toEqual(["mail"]);
    expect(chosenChannels("loop.case.asked", [{ template: viaKey("teams", "moves"), on: false }], true), "another row's choice does not count").toBeNull();
  });
});
