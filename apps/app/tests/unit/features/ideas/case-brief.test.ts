// The whole brief of a case, situation by situation: what the desk reads, what the raiser reads, and what a case without
// a route, a worth or a picture says instead. Written before briefForCase was split, so the parts have to add up to it.
import { profileOf } from "@/features/demo/profiles";
import { describe, expect, it } from "vitest";
import type { Me } from "@/features/auth/identity";
import type { ReducedCase } from "@/features/cases/reducer";
import { emptyLog } from "@/features/cases/events";
import { reduce } from "@/features/cases/reducer";
import { SEED } from "@/features/demo/seed";
import { briefForCase } from "@/features/ideas/case-brief";
import type { CaseFacts } from "@/features/ideas/case-facts";

const ctx = { people: SEED.people, depts: SEED.depts, ideas: SEED.ideas, profileOf };
const seeded = reduce(SEED, emptyLog()).cases.find((c) => c.route !== null && c.upside)!;
const reader = (userId: string, ...seatIds: string[]): Me => ({ userId, seatIds, roleIds: [] }) as unknown as Me;

const kase = (over: Partial<ReducedCase> = {}): ReducedCase => ({
  ...seeded, id: "c_x", kind: "problem", title: "Shorter changeover", from: "H. Sander", fromDept: "Quality", fromUserId: "u_raiser",
  body: "The press waits for tools.\n\nEvery Monday.\n*Goal* Half the time", upside: "€20k", reason: "Safety", linkedIdea: null,
  route: { ...seeded.route!, ownerSeatId: "seat_owner" }, status: "open", open: true, clock: 2, age: 2, assignee: "M. Roth",
  escalated: null, decided: null, question: null, history: [], ...over,
});
const facts = (over: Partial<CaseFacts> = {}): CaseFacts => ({
  promiseDays: 5, viewer: reader("u_owner", "seat_owner"), affected: [], attachments: 0, updates: 0, passTo: "M. Roth", history: "", ...over,
});
const asRaiser = facts({ side: "raiser", viewer: reader("u_raiser") });
const asFollower = facts({ side: "raiser", viewer: reader("u_lead") });
const question = { by: "T. Vogel", answer: null, day: 1, text: "Which press?" } as unknown as ReducedCase["question"];
const no = (reason: string) => ({ answer: "no", by: "T. Vogel", reason }) as unknown as ReducedCase["decided"];

const advice = (c: ReducedCase, f: CaseFacts) => {
  const { rec, recText, next, by } = briefForCase(c, ctx, f);
  return { rec, recText, next, by };
};

describe("the brief of a case, whole", () => {
  it("on the owner's desk, with evidence, updates, supporters and a history", () => {
    const f = facts({ affected: ["S. Dahl", "J. Klein", "J. Schmidt", "M. Roth", "Nobody Known"], attachments: 2, updates: 1, history: "From M. Roth" });
    expect(briefForCase(kase(), ctx, f)).toMatchSnapshot();
  });
  it("without a route, a worth, a reason or a text, past its answer date, from somebody not on the org chart", () => {
    const bare = kase({ route: null, routeId: null, upside: "", reason: "", body: " ", clock: 9, age: 9, from: "New Person", kind: "idea" });
    expect(briefForCase(bare, ctx, facts())).toMatchSnapshot();
  });
  it("names every department the raiser named, and the route owner's only when none was named", () => {
    const named = SEED.depts.slice(0, 3).map((d) => d.name).reverse();
    const depts = (affected: string[]) => briefForCase(kase(), ctx, facts({ affected })).depts;
    expect(depts([...named, "S. Dahl"]).map((d) => d.name)).toEqual(named);
    expect(depts(named)[0].members.length).toBe(SEED.people.filter((p) => p.dept === SEED.depts[2].id).length);
    expect(depts(["S. Dahl"]).map((d) => d.id)).toEqual([seeded.route!.owner.dept]);
  });
  it("names the linked idea, and the desk nobody has for the raiser", () => {
    const b = briefForCase(kase({ route: null, linkedIdea: SEED.ideas[0].id }), ctx, asRaiser);
    expect({ pattern: b.pattern, prompts: b.prompts }).toMatchSnapshot();
  });
});

describe("the advice of a case", () => {
  it("speaks to the desk", () => {
    const other = facts({ viewer: reader("u_other", "seat_other") });
    expect({
      handOn: advice(kase(), other),
      decide: advice(kase(), facts()),
      dueToday: advice(kase({ clock: 5 }), facts()),
      late: advice(kase({ clock: 7 }), facts()),
      ask: advice(kase({ upside: "" }), facts()),
      waiting: advice(kase({ status: "asked", open: false, question }), facts()),
      closed: advice(kase({ status: "decided", open: false, decided: no("") }), facts()),
    }).toMatchSnapshot();
  });
  it("speaks to the raiser, and of the raiser to a lead who follows the case", () => {
    const asked = kase({ status: "asked", question });
    expect({
      waiting: advice(kase(), asRaiser),
      late: advice(kase({ clock: 7 }), asRaiser),
      escalated: advice(kase({ escalated: { to: "K. Head" } as unknown as ReducedCase["escalated"] }), asRaiser),
      noWorth: advice(kase({ upside: "" }), asRaiser),
      noWorthFollowed: advice(kase({ upside: "" }), asFollower),
      asked: advice(asked, asRaiser),
      askedFollowed: advice(asked, asFollower),
      answered: advice(kase({ open: false, decided: no("") }), asRaiser),
      answeredWithReason: advice(kase({ open: false, decided: no("No budget") }), asRaiser),
    }).toMatchSnapshot();
  });
});
