// The notices of the steps before the desk's yes (30 Nov 2026, features/notify/loop/case.ts): the person a step asks hears what is asked; a
// reminder by hand reaches them; an answer reaches the desk and whoever added the step; a rejected idea sent again tells its desk.
import { describe, expect, it } from "vitest";
import type { SeatRow } from "@/features/auth/identity";
import type { CaseEvent, CaseEventType, EventPayload } from "@/features/cases/events";
import { reduce, type ReduceSeed } from "@/features/cases/reducer";
import { LOCAL_SEED } from "@/features/demo";
import { PROBLEMS, PROMISE_DAYS } from "@/features/demo/seed";
import { loopMails, type Person } from "../../../../helpers/loop-mails";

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
const ev = (type: CaseEventType, actor: string, payload: EventPayload = {}, day = 1, id = "n" + n++): CaseEvent =>
  ({ id, ts: 0, type, actor, actorUserId: UID[actor] ?? null, target: "c_m", payload, day });
const raised = ev("case.raised", "J. Schmidt", { kind: "idea", title: "Shorter changeover", body: "x", routeId: "r1", assignee: "T. Vogel", assigneeRoleHolderId: "s_tv" }, 0);
const mails = (events: CaseEvent[]) => {
  const all = [raised, ...events];
  return loopMails({ ev: events[events.length - 1], state: reduce(SEED, { events: all, day: 5 }), people, baseUrl: "https://acme.sellux.ch" }, "en");
};
const APPROVAL = ev("case.step.added", "T. Vogel", { stepKind: "approval", toUserId: "u_hs", to: "H. Sander", amountEur: 8000 }, 1, "st_a");

describe("STEPS notices", () => {
  it("tells the person a step asks, never for an own step", () => {
    const out = mails([APPROVAL]);
    expect(out.map((m) => m.to)).toEqual(["hs@acme.test"]);
    expect(out[0].subject).toBe("Your approval is asked: Shorter changeover");
    expect(out[0].text).toContain("T. Vogel asks you to approve this idea");
    expect(out[0].text).toContain("c_m"); // the idea, by the link the reader opens it with
    expect(mails([ev("case.step.added", "T. Vogel", { stepKind: "own", title: "Read the audit" }, 1, "st_o")])).toEqual([]);
  });

  it("reminds by hand, while the step is open", () => {
    expect(mails([APPROVAL, ev("case.step.reminded", "T. Vogel", { stepId: "st_a" }, 2)]).map((m) => m.to)).toEqual(["hs@acme.test"]);
    expect(mails([APPROVAL, ev("case.step.answered", "H. Sander", { stepId: "st_a", stepAnswer: "yes" }, 2), ev("case.step.reminded", "T. Vogel", { stepId: "st_a" }, 3)])).toEqual([]);
  });

  it("tells the desk and whoever added the step how it was answered", () => {
    const no = mails([APPROVAL, ev("case.step.answered", "H. Sander", { stepId: "st_a", stepAnswer: "no", text: "Too expensive" }, 2)]);
    expect(no.map((m) => m.to)).toEqual(["tv@acme.test"]);
    expect(no[0].text).toContain("H. Sander did not approve:");
    expect(no[0].text).toContain("Too expensive");
  });

  it("tells the desk when the raiser sends a rejected idea again", () => {
    const back = mails([ev("case.decided", "T. Vogel", { answer: "no", reason: "x".repeat(60), changeIf: "A cheaper way" }, 1), ev("case.reopened", "J. Schmidt", { why: "resent" }, 2)]);
    expect(back.map((m) => m.to)).toEqual(["tv@acme.test"]);
    expect(back[0].text).toContain("changed the idea you rejected and sent it again");
  });
});
