// An id a person sends is not a key: naming a project or a case in an event never hands out what is behind it.
// Three ways that did: raising a case under a project's id, a comment that carries somebody's id as its projectId, and a yes
// that names another case as its project.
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

const db = getDb();
const SLUG = "ids-co";
const SECRET = "only for the people on it";
const ids = { company: "", raiser: "", desk: "", nosy: "" };

const as = (userId: string, name: string, role: Viewer["role"]): Viewer => ({
  userId, companyId: ids.company, companySlug: SLUG, name, handle: null, role, epoch: 0, issuedAt: 0,
});
const send = (type: Parameters<typeof appendEventAction>[0]["type"], target: string, payload: object) =>
  appendEventAction({ slug: SLUG, id: crypto.randomUUID(), type, target, payload });
const raised = (extra: object = {}) => ({ title: "t", body: "b", routeId: null, assignee: "Desk", fromDept: "PRD", kind: "problem", ...extra });
const seen = async (caseId: string) => JSON.stringify(await loadCaseLog(SLUG, caseId));

beforeAll(async () => {
  process.env.AUTH_SECRET ??= "foreign-ids-secret-0123456789012";
  await db.company.deleteMany({});
  ids.company = (await db.company.create({ data: { slug: SLUG, name: "Ids", stage: "pilot", seedJson: toSeedJson(SEED) as object } })).id;
  const user = async (name: string, role: string) =>
    (await db.user.create({ data: { companyId: ids.company, name, email: name + "@ids.example", role, dept: "PRD" } })).id;
  ids.raiser = await user("Raiser", "member");
  ids.desk = await user("Desk", "manager");
  ids.nosy = await user("Nosy", "member");

  // An idea everyone may open, whose yes opened a draft with a step only its team reads; and a private idea.
  viewer = as(ids.raiser, "Raiser", "member");
  expect(await send("case.raised", "c_open", raised({ visibility: "everyone" }))).toEqual({ ok: true });
  expect(await send("case.raised", "c_private", raised({ visibility: "private", body: SECRET }))).toEqual({ ok: true });
  const put = (type: string, targetId: string, payload: object) =>
    db.caseEvent.create({ data: { id: crypto.randomUUID(), companyId: ids.company, day: 0, type, actor: "Desk", actorUserId: ids.desk, targetId, payload } });
  await put("case.decided", "c_open", { answer: "yes", draft: true, projectId: "p_draft", lead: "Desk", leadUserId: ids.desk });
  await put("project.step.added", "p_draft", { stepId: "s1", text: SECRET });
});

afterAll(async () => {
  await db.company.deleteMany({});
  await db.$disconnect();
});

it("the draft and the private idea are hidden to begin with", async () => {
  viewer = as(ids.nosy, "Nosy", "member");
  expect(await seen("c_open")).toContain("p_draft");
  expect(await seen("c_open")).not.toContain(SECRET);
  expect(await seen("c_private")).not.toContain(SECRET);
});

it("a case cannot be raised under a project's id", async () => {
  viewer = as(ids.nosy, "Nosy", "member");
  expect((await send("case.raised", "p_draft", raised())).ok).toBe(false);
  expect(await seen("p_draft")).not.toContain(SECRET);
});

it.each(["p_draft", "c_private"])("a comment on an own case that carries %s opens nothing", async (id) => {
  viewer = as(ids.nosy, "Nosy", "member");
  const own = "c_own_" + id;
  expect(await send("case.raised", own, raised({ projectId: id }))).toEqual({ ok: true });
  await send("case.commented", own, { text: "hi", projectId: id });
  expect(await seen(own)).not.toContain(SECRET);
});

it("a yes cannot name another case as its project", async () => {
  viewer = as(ids.nosy, "Nosy", "member");
  expect(await send("case.raised", "c_mine", raised())).toEqual({ ok: true });
  viewer = as(ids.desk, "Desk", "manager");
  expect((await send("case.decided", "c_mine", { answer: "yes", projectId: "c_private", lead: "Desk" })).ok).toBe(false);
  expect(await seen("c_mine")).not.toContain(SECRET);
});
