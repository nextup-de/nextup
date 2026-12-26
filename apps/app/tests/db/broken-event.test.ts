// One event of a wrong form must not get into the log: it would stay there and break the page of everyone who receives its case.
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { Viewer } from "@/features/auth/session";
import { toSeedJson } from "@/features/company/parse";
import { SEED } from "@/features/demo/seed";
import { getDb } from "@/lib/db/client";

let viewer: Viewer | null = null;
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/features/auth/session", () => ({ getViewerFor: vi.fn(async (slug: string) => (viewer && viewer.companySlug === slug ? viewer : null)) }));

const { appendEventAction } = await import("@/server/actions/events");
const { loadCaseLog } = await import("@/server/actions/case-log");
const { reduce } = await import("@/features/cases/reducer");
const { loadLog } = await import("@/lib/db/events");

const db = getDb();
const SLUG = "broken-co";
let companyId = "";

const send = (type: Parameters<typeof appendEventAction>[0]["type"], target: string, payload: object) =>
  appendEventAction({ slug: SLUG, id: crypto.randomUUID(), type, target, payload });
const raised = { title: "t", body: "b", routeId: null, assignee: "Desk", fromDept: "PRD", kind: "idea", visibility: "everyone" };

beforeAll(async () => {
  process.env.AUTH_SECRET ??= "broken-event-secret-0123456789012";
  await db.company.deleteMany({});
  companyId = (await db.company.create({ data: { slug: SLUG, name: "Broken", stage: "pilot", seedJson: toSeedJson(SEED) as object } })).id;
  const userId = (await db.user.create({ data: { companyId, name: "Raiser", email: "r@broken.example", role: "member", dept: "PRD" } })).id;
  viewer = { userId, companyId, companySlug: SLUG, name: "Raiser", handle: null, role: "member", epoch: 0, issuedAt: 0 };
  expect(await send("case.raised", "c_one", raised)).toEqual({ ok: true });
});

afterAll(async () => {
  await db.company.deleteMany({});
  await db.$disconnect();
});

const broken: [string, Parameters<typeof send>[0], string, object][] = [
  ["a new version whose title is a number", "case.revised", "c_one", { title: 5, body: "b2" }],
  ["a comment whose text is a list", "case.commented", "c_one", { text: ["a"] }],
  ["a raise whose title is a number", "case.raised", "c_two", { ...raised, title: 5 }],
  ["a raise whose text is an object", "case.raised", "c_three", { ...raised, body: { a: 1 } }],
];

it.each(broken)("%s is refused or fails, and leaves nothing behind", async (_, type, target, payload) => {
  const before = await db.caseEvent.count({ where: { companyId } });
  const answer = await send(type, target, payload).catch(() => ({ ok: false }));
  expect(answer.ok).toBe(false);
  expect(await db.caseEvent.count({ where: { companyId } })).toBe(before);
  expect((await loadCaseLog(SLUG, "c_one")).ok).toBe(true);
});

it("the company's log still replays, and a proper new version goes through", async () => {
  expect(await send("case.revised", "c_one", { title: "t2", body: "b2" })).toEqual({ ok: true });
  const log = await loadLog(companyId);
  expect(reduce(SEED, log).cases.find((c) => c.id === "c_one")?.title).toBe("t2");
});
