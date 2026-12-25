// A person's event on a case they may not open is refused, managers included, with the answer for a case that is not there; and the people whose
// task comes without the case itself still do it. On what the server accepts (appendEventAction) and stores.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/features/auth/session";
import type { EventPayload } from "@/features/cases/events";
import { toSeedJson } from "@/features/company/parse";
import { EMPTY_SEED } from "@/features/company/empty";
import { getDb } from "@/lib/db/client";
import { visibleTo } from "@/lib/db/projections/visible";

let viewer: Viewer | null = null;
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/features/auth/session", () => ({ getViewerFor: vi.fn(async (slug: string) => (viewer && viewer.companySlug === slug ? viewer : null)) }));

const { appendEventAction } = await import("@/server/actions/events");
const { handleSubmit } = await import("@/server/teams/card-actions");
type Input = Parameters<typeof appendEventAction>[0];

const db = getDb();
const SLUG = "closed-actor";
const NO = "A reason that is long enough to count as a real one for the raiser";
const user: Record<"raiser" | "desk" | "manager" | "member", string> = { raiser: "", desk: "", manager: "", member: "" };
const seat = { desk: "", manager: "" };
let companyId = "";

const as = (who: keyof typeof user): void => {
  const role = who === "manager" ? "manager" : who === "desk" ? "leader" : "member";
  viewer = { userId: user[who], companyId, companySlug: SLUG, name: who, handle: null, role, epoch: 0, issuedAt: 0 };
};
const send = (who: keyof typeof user, type: Input["type"], target: string, payload: EventPayload) => {
  as(who);
  return appendEventAction({ slug: SLUG, id: crypto.randomUUID(), type, target, payload });
};
const raise = async (id: string, visibility: "private" | "everyone") => {
  expect(await send("raiser", "case.raised", id, { title: id, body: "b", routeId: "r-shift", assignee: "Desk", fromDept: "PRD", kind: "problem", visibility })).toEqual({ ok: true });
};
const opens = async (who: keyof typeof user, caseId: string) => {
  const [mine, view] = await Promise.all([visibleTo(companyId, user[who]), db.caseView.findFirstOrThrow({ where: { companyId, caseId }, select: { accessKeys: true } })]);
  return view.accessKeys.some((k) => mine.includes(k));
};

beforeAll(async () => {
  process.env.AUTH_SECRET ??= "closed-actor-secret-0123456789abcdef";
  await db.company.deleteMany({});
  companyId = (await db.company.create({ data: { slug: SLUG, name: "Closed", stage: "pilot", seedJson: toSeedJson(EMPTY_SEED) as object } })).id;
  const unit = (await db.orgUnit.create({ data: { companyId, key: "PRD", name: "Production" } })).id;
  for (const [who, role] of [["raiser", "member"], ["desk", "leader"], ["manager", "manager"], ["member", "member"]] as const) {
    user[who] = (await db.user.create({ data: { companyId, name: who, email: who + "@closed.example", role, dept: "PRD" } })).id;
  }
  const holder = async (title: string, who: "desk" | "manager") => {
    const role = await db.orgRole.create({ data: { companyId, orgUnitId: unit, title } });
    seat[who] = (await db.orgRoleHolder.create({ data: { companyId, roleId: role.id, name: title, userId: user[who] } })).id;
    return role.id;
  };
  const deskRole = await holder("Shift lead", "desk");
  await holder("Plant manager", "manager");
  await db.routingRule.create({ data: { companyId, key: "r-shift", type: "Shift", keywords: ["shift"], ownerRoleId: deskRole, sort: 0 } });
  await db.featureFlag.createMany({ data: ["discussion", "projects"].map((key) => ({ companyId, key, enabled: true, updatedAt: new Date() })) });
  await raise("c-private", "private");
  await raise("c-open", "everyone");
});
afterAll(async () => {
  await db.company.deleteMany({});
  await db.$disconnect();
});

/** What a manager may write on an open case of their company. */
const byManager = (): [Input["type"], EventPayload][] => [
  ["case.handed", { to: "Plant manager", toRoleHolderId: seat.manager, why: "I take this one over" }],
  ["case.discussion", { invited: ["manager"], invitedUserIds: [user.manager], missing: "Numbers" }],
  ["case.override", { proposed: "r-shift", chosen: "r-shift" }],
  ["case.read", {}],
  ["case.asked", { text: "Which line is it?" }],
  ["case.decided", { answer: "yes", note: "Go" }],
  ["case.decided", { answer: "no", reason: NO, changeIf: "Budget" }],
  ["case.costed", { eur: 100, basis: "Offer" }],
  ["case.step.added", { stepId: "s1", stepKind: "own", title: "Look into it" }],
  ["case.merged", { into: "c-open" }],
  ["case.linked", { to: "c-open" }],
  ["case.commented", { text: "Hi" }],
];

describe("a private idea and a manager who has its id", () => {
  it("takes no event of theirs, says what it says for no such case, and stays closed", async () => {
    const before = await db.caseEvent.count({ where: { companyId } });
    for (const [type, payload] of byManager()) {
      const told = await send("manager", type, "c-private", payload);
      expect(told, type).toEqual({ ok: false, error: "No such case." });
      expect(await send("manager", type, "c-nowhere", payload), type + " nowhere").toEqual(told);
    }
    expect(await db.caseEvent.count({ where: { companyId } })).toBe(before);
    expect(await opens("manager", "c-private")).toBe(false);
  });

  it("answers a member and a pass that goes up, back or to nobody the same way", async () => {
    for (const payload of [{ up: true, why: "Somebody above me" }, { back: true, why: "This is not mine" }, { why: "x" }] as EventPayload[]) {
      for (const who of ["manager", "member"] as const) expect(await send(who, "case.handed", "c-private", payload)).toEqual({ ok: false, error: "No such case." });
    }
  });
});

describe("whoever may open it works as before", () => {
  it("a colleague of a department the raiser picked answers from a Teams card, like in the app", async () => {
    expect(await send("raiser", "case.raised", "c-unit", {
      title: "c-unit", body: "b", routeId: "r-shift", assignee: "Desk", fromDept: "PRD", kind: "problem", visibility: "custom", seenBy: ["Production"],
    })).toEqual({ ok: true });
    expect(await opens("member", "c-unit")).toBe(true);
    const company = { id: companyId, slug: SLUG, name: "Closed", stage: "pilot", entraTenantId: null };
    const person = await db.user.findFirstOrThrow({ where: { id: user.member, companyId } });
    const reply = (caseId: string) => handleSubmit(
      company, person, { id: "m-" + caseId, value: { kind: "message", caseId, cardId: "c1", withUserId: user.raiser, text: "From Teams" } }, "en",
    );
    const said = (caseId: string) => db.caseEvent.count({ where: { companyId, targetId: caseId, type: "case.commented", source: "teams" } });
    await reply("c-unit");
    expect(await said("c-unit")).toBe(1);
    expect(JSON.stringify(await reply("c-private"))).toContain("No such case");
    expect(await said("c-private")).toBe(0);
  });

  it("a manager on an open case, its desk and its raiser on the private one", async () => {
    expect(await send("manager", "case.handed", "c-open", byManager()[0][1])).toEqual({ ok: true });
    expect(await opens("desk", "c-private")).toBe(true);
    expect(await send("desk", "case.asked", "c-private", { text: "Which line is it?" })).toEqual({ ok: true });
    expect(await send("raiser", "case.answered", "c-private", { text: "Line 3" })).toEqual({ ok: true });
    expect(await send("desk", "case.handed", "c-private", byManager()[0][1])).toEqual({ ok: true });
    expect(await opens("manager", "c-private")).toBe(true);
    expect(await send("manager", "case.read", "c-private", {})).toEqual({ ok: true });
  });
});
