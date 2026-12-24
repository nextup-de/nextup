// A message to someone about an idea (features/notify/loop/case.ts; Kevin, 1 Dec 2026): a conversation reaches its person, a step's chat the
// other side; a comment for everyone reaches the raiser as one in Explore; the bell counts a message as something for you.
import { describe, expect, it } from "vitest";
import type { SeatRow } from "@/features/auth/identity";
import type { CaseEvent, CaseEventType, EventPayload } from "@/features/cases/events";
import { reduce, type ReduceSeed } from "@/features/cases/reducer";
import { LOCAL_SEED } from "@/features/demo";
import { PROBLEMS, PROMISE_DAYS } from "@/features/demo/seed";
import { needsYou } from "@/features/notify/notices";
import { loopNotices } from "@/features/notify/loop";
import type { Person } from "../../../helpers/loop-mails";

const seats: SeatRow[] = [
  { id: "s_tv", roleId: "role_owner", label: "T. Vogel", userId: "u_tv", sort: 0 },
  { id: "s_hs", roleId: "role_fin", label: "H. Sander", userId: "u_hs", sort: 1 },
];
const routes = LOCAL_SEED.routes.map((r) => (r.id === "r1" ? { ...r, ownerRoleId: "role_owner", ownerSeatId: "s_tv" } : r));
const SEED: ReduceSeed = { cases: [], ideas: [], problems: PROBLEMS, routes, promiseDays: PROMISE_DAYS, seats };
const UID: Record<string, string> = { "T. Vogel": "u_tv", "H. Sander": "u_hs", "J. Schmidt": "u_js", "C. Ilg": "u_ci" };
const people: Person[] = [
  { id: "u_js", name: "J. Schmidt", email: "js@acme.test" }, { id: "u_tv", name: "T. Vogel", email: "tv@acme.test" },
  { id: "u_hs", name: "H. Sander", email: "hs@acme.test" }, { id: "u_ci", name: "C. Ilg", email: "ci@acme.test" },
];
let n = 0;
const ev = (type: CaseEventType, actor: string, payload: EventPayload = {}, day = 1, id = "m" + n++): CaseEvent =>
  ({ id, ts: 0, type, actor, actorUserId: UID[actor] ?? null, target: "c_m", payload, day });
const raised = ev("case.raised", "J. Schmidt", { kind: "idea", title: "Shorter changeover", body: "x", routeId: "r1", assignee: "T. Vogel", assigneeRoleHolderId: "s_tv" }, 0);
const STEP = ev("case.step.added", "T. Vogel", { stepKind: "check", title: "Which line?", toUserId: "u_hs", to: "H. Sander" }, 1, "st_c");
const notices = (events: CaseEvent[]) => loopNotices({ ev: events[events.length - 1], state: reduce(SEED, { events: [raised, ...events], day: 5 }), people, baseUrl: "https://acme.sellux.ch" });
const raised2: CaseEvent = { ...ev("case.raised", "C. Ilg", { kind: "idea", title: "Batch record typed twice", body: "y", routeId: "r1", assignee: "T. Vogel", assigneeRoleHolderId: "s_tv" }, 0), target: "c_n" };

describe("MESSAGE notices", () => {
  it("a conversation reaches its person, with the message", () => {
    const out = notices([ev("case.commented", "J. Schmidt", { text: "Can Quality print it?", withUserId: "u_ci" })]);
    expect(out.map((x) => x.userId)).toEqual(["u_ci"]);
    expect(out[0].subject).toBe("J. Schmidt wrote to you: Shorter changeover");
    expect(out[0].text).toContain("Can Quality print it?");
  });
  it("a step's chat reaches the step's person, and their answer whoever added the step", () => {
    expect(notices([STEP, ev("case.commented", "J. Schmidt", { text: "Line 3?", stepId: "st_c" }, 2)]).map((x) => x.userId)).toEqual(["u_hs"]);
    expect(notices([STEP, ev("case.commented", "H. Sander", { text: "Line 3.", stepId: "st_c" }, 2)]).map((x) => x.userId)).toEqual(["u_tv"]);
  });
  it("a comment for everyone reaches the raiser as a comment in Explore, under Earlier; a message counts as for you", () => {
    const out = notices([ev("case.commented", "C. Ilg", { text: "Count me in." })]);
    expect(out.map((x) => [x.userId, x.template])).toEqual([["u_js", "loop.case.explore"]]);
    expect(out[0].subject).toBe("C. Ilg commented on your idea: Shorter changeover");
    expect(notices([ev("case.commented", "J. Schmidt", { text: "My own note." })]), "the raiser's own comment tells no one").toEqual([]);
    expect(needsYou("loop.case.commented")).toBe(true);
    expect(needsYou("loop.case.explore")).toBe(false);
  });
});

describe("MERGE notices", () => {
  it("both raisers hear which idea theirs was joined with", () => {
    const merged: CaseEvent = { ...ev("case.merged", "T. Vogel", { into: "c_m" }, 2), target: "c_n" };
    const out = loopNotices({ ev: merged, state: reduce(SEED, { events: [raised, raised2, merged], day: 5 }), people, baseUrl: "https://acme.sellux.ch" });
    expect(out.map((x) => x.userId).sort()).toEqual(["u_ci", "u_js"]);
    expect(out.find((x) => x.userId === "u_ci")?.text).toContain("T. Vogel joined your idea with “Shorter changeover”.");
    expect(out.find((x) => x.userId === "u_js")?.text).toContain("“Batch record typed twice”");
  });
  it("a private idea merged into an open one stays unnamed for the open one's raiser (SEE, D24)", () => {
    const hidden: CaseEvent = { ...raised2, id: "m_hidden", payload: { ...raised2.payload, visibility: "private" } };
    const merged: CaseEvent = { ...ev("case.merged", "T. Vogel", { into: "c_m" }, 2), target: "c_n" };
    const out = loopNotices({ ev: merged, state: reduce(SEED, { events: [raised, hidden, merged], day: 5 }), people, baseUrl: "https://acme.sellux.ch" });
    const js = out.find((x) => x.userId === "u_js");
    expect(js?.subject).toBe("Your idea was joined: Shorter changeover");
    expect(js?.text).toContain("T. Vogel joined your idea with another one.");
    expect(`${js?.subject} ${js?.text}`).not.toContain("Batch record typed twice");
    expect(out.find((x) => x.userId === "u_ci")?.text, "the private idea's own raiser still hears where it went").toContain("“Shorter changeover”");
  });
});
