// What a signed-in person with browser tools can send: every event type the app may append, with recorded payloads whose fields are swapped for
// values of a wrong form and for ids of things they may not open. Whatever the server answers, the log still replays, every page still gets its
// data, and nobody reads more than before. The picks are drawn from a fixed seed, so a failure repeats.
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { Viewer } from "@/features/auth/session";
import type { EventPayload } from "@/features/cases/events";
import { APP_EVENT_TYPES } from "@/features/cases/persist";
import { reduce, type State } from "@/features/cases/reducer";
import { toSeedJson } from "@/features/company/parse";
import { SEED } from "@/features/demo/seed";
import { getDb } from "@/lib/db/client";
import { REPLAY_ROWS } from "../unit/helpers/events-replay";

let viewer: Viewer | null = null;
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/features/auth/session", () => ({ getViewerFor: vi.fn(async (slug: string) => (viewer && viewer.companySlug === slug ? viewer : null)) }));

const { appendEventAction } = await import("@/server/actions/events");
const { loadCaseLog } = await import("@/server/actions/case-log");
const { loadLogFor } = await import("@/lib/db/viewer-log");
const { loadLog } = await import("@/lib/db/events");
const { seedFor } = await import("@/server/company-seed");

const db = getDb();
const SLUG = "hostile-co";
const SECRET = "only for the people on it";
const people: Record<"raiser" | "desk" | "nosy", Viewer | null> = { raiser: null, desk: null, nosy: null };
let companyId = "";

type AppType = (typeof APP_EVENT_TYPES)[number];
const send = (type: AppType, target: string | null, payload: object) =>
  appendEventAction({ slug: SLUG, id: crypto.randomUUID(), type, target, payload: payload as EventPayload });

/** Small and repeatable (mulberry32). */
function dice(seed: number) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  return { chance: (p: number) => next() < p, pick: <T>(from: readonly T[]): T => from[Math.floor(next() * from.length)] };
}

const FOREIGN = ["p_draft", "c_private", "c_open", "c_nosy", "nobody"];
const JUNK: readonly unknown[] = [5, -1, 1e300, "", "x".repeat(400), true, null, [], [null], [5], {}, { a: { b: 1 } }, "__proto__", "constructor"];
const ID_FIELDS = ["projectId", "projectId", "userId", "into", "follows", "stepId", "duplicateOf"];
const TARGETS = ["c_open", "c_private", "c_nosy", "p_draft", "p_run", null, "c_new", "__proto__"];

const texts = (s: State) => [
  ...s.cases.flatMap((c) => [c.id, c.title, c.body, c.from]),
  ...s.projects.flatMap((p) => [p.id, p.title, ...p.steps.flatMap((x) => [x.id, x.text])]),
];

beforeAll(async () => {
  process.env.AUTH_SECRET ??= "hostile-events-secret-0123456789abc";
  await db.company.deleteMany({});
  companyId = (await db.company.create({ data: { slug: SLUG, name: "Hostile", stage: "pilot", seedJson: toSeedJson(SEED) as object } })).id;
  const person = async (name: string, role: Viewer["role"]): Promise<Viewer> => {
    const { id } = await db.user.create({ data: { companyId, name, email: name + "@hostile.example", role, dept: "PRD" } });
    return { userId: id, companyId, companySlug: SLUG, name, handle: null, role, epoch: 0, issuedAt: 0 };
  };
  people.raiser = await person("Raiser", "member");
  people.desk = await person("Desk", "manager");
  people.nosy = await person("Nosy", "member");

  const raised = (extra: object) => ({ title: "t", body: "b", routeId: null, assignee: "Desk", fromDept: "PRD", kind: "idea", ...extra });
  viewer = people.raiser;
  expect(await send("case.raised", "c_open", raised({ visibility: "everyone" }))).toEqual({ ok: true });
  expect(await send("case.raised", "c_private", raised({ visibility: "private", body: SECRET }))).toEqual({ ok: true });
  expect(await send("case.raised", "c_ran", raised({ visibility: "everyone" }))).toEqual({ ok: true });
  viewer = people.nosy;
  expect(await send("case.raised", "c_nosy", raised({ visibility: "everyone" }))).toEqual({ ok: true });
  const lead = { lead: "Desk", leadUserId: people.desk.userId };
  const put = (type: string, targetId: string, payload: object) =>
    db.caseEvent.create({ data: { id: crypto.randomUUID(), companyId, day: 0, type, actor: "Desk", actorUserId: people.desk!.userId, targetId, payload } });
  await put("case.decided", "c_open", { answer: "yes", draft: true, projectId: "p_draft", ...lead });
  await put("project.step.added", "p_draft", { stepId: "s1", text: SECRET });
  await put("case.decided", "c_ran", { answer: "yes", projectId: "p_run", ...lead });
  await put("project.step.added", "p_run", { stepId: "s1", text: "Open step" });
});

afterAll(async () => {
  await db.company.deleteMany({});
  await db.$disconnect();
});

/** What a page of this company needs, for each of the three. */
async function everythingStillWorks(): Promise<void> {
  const seed = await seedFor(SLUG);
  const state = reduce(seed, await loadLog(companyId));
  expect(texts(state).filter((x) => typeof x !== "string")).toEqual([]);
  for (const p of Object.values(people)) {
    const { log } = await loadLogFor(companyId, { userId: p!.userId, role: p!.role }, new Date(), seed);
    expect(() => reduce(seed, log)).not.toThrow();
  }
}

it("no event of any type breaks the company or opens something to a member who may not read it", async () => {
  const d = dice(20261226);
  let stored = 0;
  for (const type of APP_EVENT_TYPES) {
    const samples = REPLAY_ROWS.filter((r) => r.type === type).map((r) => r.payload as Record<string, unknown>);
    for (let n = 0; n < 12; n += 1) {
      const payload: Record<string, unknown> = { ...(samples.length > 0 ? d.pick(samples) : {}) };
      // Half of them are proper events that only name a foreign id; the other half is broken in several places.
      const proper = n % 2 === 0;
      if (proper) payload[d.pick(ID_FIELDS)] = d.pick(FOREIGN);
      else for (const key of Object.keys(payload)) if (d.chance(0.35)) payload[key] = d.pick(d.chance(0.4) ? FOREIGN : JUNK);
      if (!proper && d.chance(0.3)) payload[d.pick([...ID_FIELDS, "title", "text", "approvals"])] = d.pick([...FOREIGN, ...JUNK]);
      // The nosy member most of the time; the two others write what the nosy one must not get to see either.
      viewer = d.pick([people.nosy, people.nosy, people.raiser, people.desk]);
      const target = viewer === people.nosy && proper ? d.pick(["c_nosy", "p_draft"]) : d.pick(TARGETS);
      // Stopping a draft opens it to everyone who may open its idea: that is how the rule stands today (projects/views.ts isOpenDraft).
      if (type === "project.stopped" && target === "p_draft") continue;
      const answer = await send(type, target, payload).catch(() => ({ ok: false }));
      if (answer.ok) stored += 1;
    }
    await everythingStillWorks();
    viewer = people.nosy;
    for (const id of [...FOREIGN, ...TARGETS]) if (id !== null) expect([type, id, JSON.stringify(await loadCaseLog(SLUG, id)).includes(SECRET)]).toEqual([type, id, false]);
  }
  expect(stored).toBeGreaterThan(15); // else the test only ever hears no
}, 240_000);
