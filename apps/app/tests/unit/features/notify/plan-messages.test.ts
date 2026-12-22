// The platform button left of Send (Paper "Messages · interactions" 3-4; Kevin, 4 Dec 2026): a message picked for Teams or Email also goes to
// its person that way, on top of what they chose for themselves; Teams that does not reach them becomes mail; In NextUp changes nothing.
import { describe, expect, it } from "vitest";
import type { SeatRow } from "@/features/auth/identity";
import type { CaseEvent, CaseEventType, EventPayload } from "@/features/cases/events";
import { reduce, type ReduceSeed } from "@/features/cases/reducer";
import { LOCAL_SEED } from "@/features/demo";
import { PROBLEMS, PROMISE_DAYS } from "@/features/demo/seed";
import { planNotices, type PlanCtx, type PlanPerson } from "@/features/notify/plan";

const seats: SeatRow[] = [{ id: "s_tv", roleId: "role_owner", label: "T. Vogel", userId: "u_tv", sort: 0 }];
const routes = LOCAL_SEED.routes.map((r) => (r.id === "r1" ? { ...r, ownerRoleId: "role_owner", ownerSeatId: "s_tv" } : r));
const SEED: ReduceSeed = { cases: [], ideas: [], problems: PROBLEMS, routes, promiseDays: PROMISE_DAYS, seats };
const UID: Record<string, string> = { "T. Vogel": "u_tv", "J. Schmidt": "u_js", "C. Ilg": "u_ci" };
const base: PlanPerson[] = [
  { id: "u_js", email: "js@acme.test", locale: "en", name: "J. Schmidt" },
  { id: "u_tv", email: "tv@acme.test", locale: "en", name: "T. Vogel" },
  { id: "u_ci", email: "ci@acme.test", locale: "en", name: "C. Ilg" },
];
let n = 0;
const ev = (type: CaseEventType, actor: string, payload: EventPayload = {}, day = 1): CaseEvent =>
  ({ id: "m" + n++, ts: 0, type, actor, actorUserId: UID[actor] ?? null, target: "c_m", payload, day });
const raised = ev("case.raised", "J. Schmidt", { kind: "idea", title: "Shorter changeover", body: "x", routeId: "r1", assignee: "T. Vogel", assigneeRoleHolderId: "s_tv" }, 0);
const plan = (payload: EventPayload, over: Partial<PlanCtx> = {}) => {
  const msg = ev("case.commented", "J. Schmidt", { text: "Can Quality print it?", withUserId: "u_ci", ...payload });
  const ctx: PlanCtx = {
    companyId: "co1", state: reduce(SEED, { events: [raised, msg], day: 2 }), people: base, prefs: [], company: { stage: "pilot", notifications: true, n8n: true },
    subscriptions: [], baseUrl: "https://app.test/acme", ...over,
  };
  return planNotices(msg, ctx).filter((d) => d.recipientUserId === "u_ci").map((d) => d.channel).sort();
};
const teamsFor = (id: string) => base.map((p) => (p.id === id ? { ...p, teams: true } : p));

describe("MESSAGE channel picked by the writer", () => {
  it("In NextUp: what the person gets anyway", () => {
    expect(plan({})).toEqual(["inapp", "mail"]);
    expect(plan({}, { teamsOn: true, people: teamsFor("u_ci") })).toEqual(["inapp", "teams"]);
  });
  it("Email: also by mail, next to their Teams", () => {
    expect(plan({ sendVia: "mail" }, { teamsOn: true, people: teamsFor("u_ci") })).toEqual(["inapp", "mail", "teams"]);
    expect(plan({ sendVia: "mail" })).toEqual(["inapp", "mail"]);
  });
  it("Teams: also in Teams; where Teams does not reach them, by mail", () => {
    expect(plan({ sendVia: "teams" }, { teamsOn: true, people: teamsFor("u_ci") })).toEqual(["inapp", "teams"]);
    expect(plan({ sendVia: "teams" }, { teamsOn: true, prefs: [{ userId: "u_ci", template: "via:teams:asks", on: false }, { userId: "u_ci", template: "via:mail:asks", on: true }], people: teamsFor("u_ci") }))
      .toEqual(["inapp", "mail", "teams"]);
    expect(plan({ sendVia: "teams" }, { teamsOn: false, people: teamsFor("u_ci") })).toEqual(["inapp", "mail"]);
  });
});
