// What a follower hears (case.followed, Kevin 1 Dec 2026; features/notify/loop/case.ts): one line when a step is added or answered, when the idea
// is decided and when it is sent again, under its own template (loop.case.following); never the desk's reasons; nothing after unfollowing.
import { describe, expect, it } from "vitest";
import type { SeatRow } from "@/features/auth/identity";
import type { CaseEvent, CaseEventType, EventPayload } from "@/features/cases/events";
import { reduce, type ReduceSeed } from "@/features/cases/reducer";
import { LOCAL_SEED } from "@/features/demo";
import { PROBLEMS, PROMISE_DAYS } from "@/features/demo/seed";
import { loopNotices } from "@/features/notify/loop";
import type { Person } from "../../../../helpers/loop-mails";
import { FOLLOWING_TEMPLATE } from "@/features/notify/loop/case";
import { needsYou } from "@/features/notify/notices";

const seats: SeatRow[] = [
  { id: "s_tv", roleId: "role_owner", label: "T. Vogel", userId: "u_tv", sort: 0 },
  { id: "s_hs", roleId: "role_fin", label: "H. Sander", userId: "u_hs", sort: 1 },
];
const routes = LOCAL_SEED.routes.map((r) => (r.id === "r1" ? { ...r, ownerRoleId: "role_owner", ownerSeatId: "s_tv" } : r));
const SEED: ReduceSeed = { cases: [], ideas: [], problems: PROBLEMS, routes, promiseDays: PROMISE_DAYS, seats };
const UID: Record<string, string> = { "T. Vogel": "u_tv", "H. Sander": "u_hs", "J. Schmidt": "u_js", "C. Ilg": "u_ci" };
const people: Person[] = [
  { id: "u_js", name: "J. Schmidt", email: "js@acme.test" },
  { id: "u_tv", name: "T. Vogel", email: "tv@acme.test" },
  { id: "u_hs", name: "H. Sander", email: "hs@acme.test" },
  { id: "u_ci", name: "C. Ilg", email: "ci@acme.test" },
];
let n = 0;
const ev = (type: CaseEventType, actor: string, payload: EventPayload = {}, day = 1, id = "f" + n++): CaseEvent =>
  ({ id, ts: 0, type, actor, actorUserId: UID[actor] ?? null, target: "c_m", payload, day });
const raised = ev("case.raised", "J. Schmidt", { kind: "idea", title: "Shorter changeover", body: "x", routeId: "r1", assignee: "T. Vogel", assigneeRoleHolderId: "s_tv" }, 0);
const FOLLOW = ev("case.followed", "C. Ilg", {}, 1);
const notices = (events: CaseEvent[]) =>
  loopNotices({ ev: events[events.length - 1], state: reduce(SEED, { events: [raised, ...events], day: 5 }), people, baseUrl: "https://acme.sellux.ch" });
const ilg = (events: CaseEvent[]) => notices(events).filter((x) => x.userId === "u_ci");

describe("FOLLOW notices", () => {
  it("a step added and answered reach the follower, under the following template, not as something that needs them", () => {
    const step = ev("case.step.added", "T. Vogel", { stepKind: "check", title: "Which line?", toUserId: "u_hs", to: "H. Sander" }, 2, "st_c");
    const added = ilg([FOLLOW, step]);
    expect(added).toHaveLength(1);
    expect(added[0].template).toBe(FOLLOWING_TEMPLATE);
    expect(added[0].subject).toBe("An idea you follow moved: Shorter changeover");
    expect(added[0].text).toContain("T. Vogel added a step: Which line?.");
    expect(needsYou(FOLLOWING_TEMPLATE)).toBe(false);
    const answered = ilg([FOLLOW, step, ev("case.step.answered", "H. Sander", { stepId: "st_c", stepAnswer: "done", text: "Line 3" }, 3)]);
    expect(answered[0].text).toContain("H. Sander answered the step: Which line?.");
  });

  it("the decision without the desk's reason; the idea sent again; the raiser's and the desk's own notices keep their template", () => {
    const no = ev("case.decided", "T. Vogel", { answer: "no", reason: "The budget for this year is already spent on the new line.", changeIf: "A cheaper way" }, 3);
    const out = notices([FOLLOW, no]);
    const mine = out.filter((x) => x.userId === "u_ci");
    expect(mine[0].text).toContain("T. Vogel did not take it on for now.");
    expect(mine[0].text).not.toContain("budget");
    expect(out.find((x) => x.userId === "u_js")?.template).toBeUndefined();
    const again = ilg([FOLLOW, no, ev("case.revised", "J. Schmidt", { body: "Cheaper" }, 4), ev("case.reopened", "J. Schmidt", { why: "resent" }, 4)]);
    expect(again[0].text).toContain("J. Schmidt changed it and sent it again.");
  });

  it("nothing after unfollowing; a follower the step asks gets only the step's own notice", () => {
    const step = ev("case.step.added", "H. Sander", { stepKind: "check", title: "Which line?", toUserId: "u_ci", to: "C. Ilg" }, 2, "st_d");
    const other = ev("case.step.added", "T. Vogel", { stepKind: "check", title: "Which shift?", toUserId: "u_hs", to: "H. Sander" }, 2, "st_e");
    expect(ilg([FOLLOW, ev("case.unfollowed", "C. Ilg", {}, 2), other])).toEqual([]);
    const asked = ilg([FOLLOW, step]);
    expect(asked).toHaveLength(1);
    expect(asked[0].template).toBeUndefined(); // asked by the step: the step's own notice, not the follower's copy
  });
});
