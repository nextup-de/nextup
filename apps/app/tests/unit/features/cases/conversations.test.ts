// The idea's other conversations (features/cases/conversations.ts; Kevin, 1 Dec 2026): a step's chat with its person, and a conversation with
// one person about the idea, listed for the two people in it; who may start one is asked of the rights code.
import { describe, expect, it } from "vitest";
import { meFor } from "@/features/auth/identity";
import { conversationsOf } from "@/features/cases/conversations";
import type { CaseEvent, EventPayload } from "@/features/cases/events";
import { mayAppend, type Actor } from "@/features/cases/permissions";
import type { State } from "@/features/cases/reducer";
import { commentsOn } from "@/features/cases/selectors";
import { ev, raised, SEATS, stateOf } from "@/features/projects/project-fixture";

const DAY = 20;
const kase = (s: State) => s.cases.find((c) => c.id === "c_a")!;
const name = (id: string) => ({ u_hs: "H. Sander", u_ci: "C. Ilg", u_tv: "T. Vogel", u_js: "J. Schmidt" } as Record<string, string>)[id] ?? null;
const step: CaseEvent = { ...ev("case.step.added", "T. Vogel", "c_a", { stepKind: "approval", toUserId: "u_hs", to: "H. Sander", amountEur: 8000 }, 12), id: "st_f" };
const said = (by: string, payload: EventPayload, day = 13) => ev("case.commented", by, "c_a", payload, day);
const RAISER: Actor = { role: "member", name: "J. Schmidt", handle: null, userId: "u_js", me: meFor("u_js", SEATS) };

describe("CONVERSATIONS", () => {
  it("a step that asks someone is a conversation with them; the raiser's talk with one person is theirs and that person's", () => {
    const events = [raised(), step, said("J. Schmidt", { text: "Is €8,000 enough?", stepId: "st_f" }), said("J. Schmidt", { text: "Can Quality print it?", withUserId: "u_ci" }), said("C. Ilg", { text: "Yes, from the MES.", withUserId: "u_js" }, 14)];
    const s = stateOf(events, DAY);
    const mine = conversationsOf(kase(s), { events, day: DAY }, "u_js", name);
    expect(mine.map((c) => [c.id, c.name, c.lines.map((l) => l.text)])).toEqual([
      ["step:st_f", "H. Sander", ["Is €8,000 enough?"]],
      ["with:u_ci", "C. Ilg", ["Can Quality print it?", "Yes, from the MES."]],
    ]);
    expect(conversationsOf(kase(s), { events, day: DAY }, "u_ci", name).find((c) => c.kind === "with")?.name).toBe("J. Schmidt");
    expect(conversationsOf(kase(s), { events, day: DAY }, "u_tv", name).some((c) => c.kind === "with"), "not T. Vogel's").toBe(false);
    // The person the step asks talks there with whoever added it.
    expect(conversationsOf(kase(s), { events, day: DAY }, "u_hs", name)[0]).toMatchObject({ id: "step:st_f", name: "T. Vogel", userId: "u_tv" });
    // Neither a step's chat nor a conversation is a comment for everyone.
    expect(commentsOn({ events, day: DAY }, "c_a")).toEqual([]);
  });

  it("the rights: a conversation is with one other person, never inside a step's chat", () => {
    const s = stateOf([raised(), step], DAY);
    const ask = (payload: EventPayload) => mayAppend(RAISER, { type: "case.commented", target: "c_a", payload: { text: "Hi", ...payload } }, s).ok;
    expect(ask({ withUserId: "u_ci" })).toBe(true);
    expect(ask({ withUserId: "u_js" })).toBe(false);
    expect(ask({ withUserId: "u_ci", stepId: "st_f" })).toBe(false);
    expect(ask({ stepId: "st_f" })).toBe(true);
  });
});
