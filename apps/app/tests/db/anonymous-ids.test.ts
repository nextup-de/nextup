// An idea raised under a handle stays anonymous in the data a colleague's browser receives, not only on the page: their real user id never
// stands beside the handle, and nothing they did elsewhere, by name or on another idea, carries the id this idea shows.
// Asked of what leaves the server, serialised: the shell's log and seed, one case's log, the people the shell names.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/features/auth/session";
import type { EventPayload } from "@/features/cases/events";
import { reduce } from "@/features/cases/reducer";
import { getDb } from "@/lib/db/client";
import { companySeed } from "@/lib/db/companies";
import { pseudonymLabelsFor } from "@/lib/db/pseudonymise";
import { personLinksFor } from "@/server/read-models/people";
import { shellDataFor } from "@/server/shell-data";
import { HANDLE, makeCompany, NAME, OTHERS, raise, viewerOf, type Company, type Received, type Who } from "./anonymous-company";

let viewer: Viewer | null = null;
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/features/auth/session", () => ({ getViewerFor: vi.fn(async (slug: string) => (viewer && viewer.companySlug === slug ? viewer : null)) }));

const { appendEventAction } = await import("@/server/actions/events");
const { loadCaseLog } = await import("@/server/actions/case-log");
type Type = Parameters<typeof appendEventAction>[0]["type"];

const db = getDb();
let co: Company;
const CASES = ["c-anon", "c-line", "c-named", "c-kim"];

async function send(who: Who, type: Type, target: string, payload: EventPayload = {}) {
  viewer = viewerOf(co, who);
  expect(await appendEventAction({ slug: co.slug, id: crypto.randomUUID(), type, target, payload }), type + " by " + who).toEqual({ ok: true });
}

/** Everything the server hands this person's browser: the shell, then each idea's own page. */
async function browserOf(who: Who): Promise<Received> {
  viewer = viewerOf(co, who);
  const company = await db.company.findUniqueOrThrow({ where: { id: co.id }, select: { id: true, seedJson: true, stage: true } });
  const { log, seed } = await shellDataFor(viewer, await companySeed(company));
  const cases: Received["cases"] = [];
  for (const id of CASES) { const got = await loadCaseLog(co.slug, id); if (got.ok) cases.push(got); }
  return { log: log!, seed, people: [await personLinksFor(co.id), await pseudonymLabelsFor(co.id)], cases };
}

type Fact = Record<string, unknown>;
/** Every object in it, however deep. */
function objects(v: unknown): Fact[] {
  if (Array.isArray(v)) return v.flatMap(objects);
  return v !== null && typeof v === "object" ? [v as Fact, ...Object.values(v).flatMap(objects)] : [];
}
/** The ids an idea or project shows for whoever stands under the handle there. */
const idsUnderHandle = (got: Received, target: string): Set<string> =>
  new Set(objects([got.log, got.cases]).filter((o) => o.target === target && o.actor === HANDLE).map((o) => String(o.actorUserId)));

beforeAll(async () => {
  process.env.AUTH_SECRET ??= "anonymous-ids-secret-0123456789abcdef";
  co = await makeCompany("anon-ids");
  await send("jonas", "case.raised", "c-anon", raise("Under the handle", { visibility: "everyone" }));
  await send("jonas", "case.raised", "c-line", raise("Under the handle, no choice"));
  await send("jonas", "case.raised", "c-named", raise("By name", { visibility: "everyone", asName: true }));
  await send("kim", "case.raised", "c-kim", raise("Somebody else's", { visibility: "everyone" }));
  await send("jonas", "case.commented", "c-kim", { text: "Same on my line" });
  await send("jonas", "case.affected", "c-kim", { why: "Every shift" });
  await send("jonas", "case.commented", "c-anon", { text: "One more thing" });
  await send("lars", "case.asked", "c-anon", { text: "Which line?" });
  await send("jonas", "case.answered", "c-anon", { text: "Line 3" });
  await send("lars", "case.decided", "c-anon", { answer: "yes", projectId: "p-anon", lead: "Lars Sander", leadUserId: co.user.lars, title: "The project" });
  await send("lars", "project.member", "p-anon", { name: NAME, userId: co.user.jonas, on: true });
  await send("jonas", "project.commented", "p-anon", { text: "Happy to help" });
  await send("jonas", "project.step.added", "p-anon", { stepId: "s1", text: "Measure it", owner: NAME, ownerUserId: co.user.jonas });
}, 60_000);

afterAll(async () => {
  await db.company.deleteMany({ where: { slug: "anon-ids" } });
  await db.$disconnect();
});

describe.each(OTHERS)("what %s's browser receives", (who) => {
  it("never has the real id beside the handle, or anywhere in what happened on an idea raised under it", async () => {
    const got = await browserOf(who);
    expect(JSON.stringify(got.log)).toContain(HANDLE);
    const facts = objects(got);
    for (const o of facts.filter((x) => "actor" in x || "from" in x)) {
      if (o.actor === HANDLE || o.from === HANDLE || o.target === "c-anon" || o.target === "c-line") expect(JSON.stringify(o)).not.toContain(co.user.jonas);
    }
    // And no one object names both, so no other field carries the tie.
    for (const o of facts.filter((x) => Object.values(x).includes(HANDLE))) expect(Object.values(o)).not.toContain(co.user.jonas);
  });

  it("shares no id between the ideas, but for an idea and its own project", async () => {
    const got = await browserOf(who);
    const shown = new Map(["c-anon", "c-line", "c-kim"].map((id) => [id, idsUnderHandle(got, id)]));
    const all = [...shown.values()].flatMap((s) => [...s]);
    expect(new Set(all).size).toBe(all.length);
    for (const ids of shown.values()) expect(ids.size).toBeLessThanOrEqual(1);
    expect(idsUnderHandle(got, "p-anon")).toEqual(shown.get("c-anon"));
    // By name he keeps his id: on the idea he raised by name and in the project's team.
    const named = got.log.events.find((e) => e.target === "c-named" && e.type === "case.raised");
    expect(named).toMatchObject({ actor: NAME, actorUserId: co.user.jonas });
    expect(JSON.stringify(got.log.events.find((e) => e.type === "project.member"))).toContain(co.user.jonas);
  });

  it("does not let the project say that its author is on its team", async () => {
    const got = await browserOf(who);
    const project = reduce(got.seed, got.log).projects.find((p) => p.id === "p-anon")!;
    expect(project.memberUserIds).toContain(co.user.jonas);
    expect(project.authors).toEqual([HANDLE]);
    expect(project.authorUserIds.filter((id) => project.memberUserIds.includes(id))).toEqual([]);
  });
});

it("leaves the person's own data as it is stored", async () => {
  const text = JSON.stringify(await browserOf("jonas"));
  const own = (await browserOf("jonas")).log.events.filter((e) => e.actor === HANDLE);
  expect(own.length).toBeGreaterThan(5);
  expect(own.every((e) => e.actorUserId === co.user.jonas)).toBe(true);
  expect(text).toContain(co.user.jonas);
});
