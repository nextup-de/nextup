// The cases reducer's golden: fixed logs reduced to a digest of every case, idea, project and the rest of the state. The digest in
// ./snapshot/reducer-golden.json was written from reduce() before it was split into handlers by event family; a refactor of the reducer
// must leave it byte-for-byte the same. A change that means to change an event's outcome updates the snapshot and says so.
//
// The logs: Musterwerk's working day played for 70 days (./fixtures/life-log.json, written once by features/demo/life and frozen,
// so it does not move with the reducer), the REG replay rows (one of every app event type), and the demo seed with its history.
import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { SeatRow } from "@/features/auth/identity";
import type { CaseEvent } from "@/features/cases/events";
import { logFromRows } from "@/features/cases/persist";
import { reduce, type ReduceSeed, type State } from "@/features/cases/reducer";
import { LOCAL_SEED } from "@/features/demo";
import type { Route, SeedRole } from "@/features/company/types";
import { REPLAY_ROWS } from "../../helpers/events-replay";
import life from "./fixtures/life-log.json";

const SEATS: SeatRow[] = [
  { id: "s_vogel", roleId: "role_owner", label: "T. Vogel", userId: "u_tv", sort: 0 },
  { id: "s_sander", roleId: "role_deputy", label: "H. Sander", userId: "u_hs", sort: 1 },
  { id: "s_head", roleId: "role_head", label: "K. Head", userId: "u_head", sort: 2 },
];
const ROLES: SeedRole[] = [
  { id: "role_head", orgUnitId: "u", reportsToId: null },
  { id: "role_owner", orgUnitId: "u", reportsToId: "role_head" },
  { id: "role_deputy", orgUnitId: "u", reportsToId: "role_owner" },
];
const ROUTES: Route[] = [{
  id: "r1", type: "Type", keys: ["k"], owner: { name: "T. Vogel", role: "Owner", dept: "PRD" }, deputy: "H. Sander", buddy: "B", wait: "2 days",
  ownerSeatId: "s_vogel", ownerRoleId: "role_owner", deputySeatId: "s_sander", deputyRoleId: "role_deputy",
}];
const REPLAY_SEED: ReduceSeed = { cases: [], ideas: [], problems: [], routes: ROUTES, promiseDays: 5, seats: SEATS, roles: ROLES };
const DEMO_SEED: ReduceSeed = {
  cases: LOCAL_SEED.cases, ideas: LOCAL_SEED.ideas, problems: LOCAL_SEED.problems, routes: LOCAL_SEED.routes, promiseDays: LOCAL_SEED.promiseDays,
  seats: LOCAL_SEED.seats, roles: LOCAL_SEED.roles,
};

/** JSON that keeps what JSON.stringify would lose: maps, sets, -0 and the non-finite numbers. */
const exact = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => {
  if (x instanceof Map) return { "~map": [...x.entries()] };
  if (x instanceof Set) return { "~set": [...x] };
  if (typeof x === "number" && (!Number.isFinite(x) || Object.is(x, -0))) return `~${Object.is(x, -0) ? "-0" : String(x)}`;
  return x;
});
const digest = (v: unknown) => createHash("sha256").update(exact(v)).digest("hex").slice(0, 20);
const byId = (xs: readonly { id: string }[]) => Object.fromEntries(xs.map((x) => [x.id, digest(x)]));
const summary = (s: State) => {
  const { cases, ideas, problems, projects, ...rest } = s;
  return { cases: byId(cases), ideas: byId(ideas), problems: byId(problems), projects: byId(projects), rest: digest(rest), counts: [cases.length, ideas.length, projects.length] };
};

const lifeSeed = life.seed as unknown as ReduceSeed;
const lifeEvents = life.events as unknown as CaseEvent[];

it("reduces the fixed logs to the golden digest", async () => {
  const golden = {
    life70: summary(reduce(lifeSeed, { events: lifeEvents, day: 70 })),
    life35: summary(reduce(lifeSeed, { events: lifeEvents.filter((e) => e.day <= 35), day: 35 })),
    replay: summary(reduce(REPLAY_SEED, logFromRows(REPLAY_ROWS, 14))),
    demo0: summary(reduce(DEMO_SEED, { events: [], day: 0 })),
    demo12: summary(reduce(DEMO_SEED, { events: [], day: 12 })),
  };
  await expect(JSON.stringify(golden, null, 1)).toMatchFileSnapshot("./snapshot/reducer-golden.json");
});
