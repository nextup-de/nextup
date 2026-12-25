// A conversation about an idea is between two people (features/cases/conversations.ts): what the server sends of it, to whom.
// Asked of what leaves the server - the log, one case's log, the token endpoint - not of what a page shows.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/features/auth/session";
import type { EventPayload } from "@/features/cases/events";
import { toSeedJson } from "@/features/company/parse";
import { SEED } from "@/features/demo/seed";
import { getDb } from "@/lib/db/client";
import { createToken } from "@/lib/db/tokens";
import { loadLogFor } from "@/lib/db/viewer-log";

let viewer: Viewer | null = null;
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/features/auth/session", () => ({ getViewerFor: vi.fn(async (slug: string) => (viewer && viewer.companySlug === slug ? viewer : null)) }));

const { appendEventAction } = await import("@/server/actions/events");
const { loadCaseLog } = await import("@/server/actions/case-log");
const { GET } = await import("@/app/api/[company]/events/route");

const db = getDb();
const SLUG = "talk-co";
const CASE = "c-talk";
const SECRET = "Only for Bea";
const REPLY = "Only for Ann";
const OPEN = "For everyone";
type Name = "ann" | "bea" | "cem" | "mia";
const id = {} as Record<Name, string>;
const role: Record<Name, Viewer["role"]> = { ann: "member", bea: "member", cem: "member", mia: "manager" };
let companyId = "";
let token = "";

const as = (who: Name): Viewer => ({ userId: id[who], companyId, companySlug: SLUG, name: who, handle: null, role: role[who], epoch: 0, issuedAt: 0 });
async function send(who: Name, type: "case.raised" | "case.commented" | "case.chat.seen", payload: EventPayload) {
  viewer = as(who);
  expect(await appendEventAction({ slug: SLUG, id: crypto.randomUUID(), type, target: CASE, payload })).toEqual({ ok: true });
}
/** What each way out sends this person, as text: a leak in any field counts. */
async function shipped(who: Name) {
  viewer = as(who);
  const one = await loadCaseLog(SLUG, CASE);
  expect(one.ok).toBe(true);
  return { log: JSON.stringify((await loadLogFor(companyId, { userId: id[who], role: role[who] })).log), one: JSON.stringify(one) };
}

beforeAll(async () => {
  process.env.AUTH_SECRET ??= "private-conversations-secret-0123456789";
  await db.company.deleteMany({ where: { slug: SLUG } });
  companyId = (await db.company.create({ data: { slug: SLUG, name: "Talk", stage: "pilot", seedJson: toSeedJson(SEED) as object } })).id;
  for (const who of ["ann", "bea", "cem", "mia"] as const) {
    id[who] = (await db.user.create({ data: { companyId, name: who, email: `${who}@talk.example`, role: role[who], dept: "" } })).id;
  }
  token = await createToken(companyId, "talk", ["events:read"]);
  await send("ann", "case.raised", { title: "t", body: "b", routeId: null, assignee: "Desk", fromDept: "PRD", kind: "idea", visibility: "everyone" });
  await send("ann", "case.commented", { text: SECRET, withUserId: id.bea });
  await send("bea", "case.commented", { text: REPLY, withUserId: id.ann });
  await send("bea", "case.chat.seen", { chat: "with:" + id.ann, upTo: "x" });
  await send("cem", "case.commented", { text: OPEN });
});

afterAll(async () => {
  await db.company.deleteMany({ where: { slug: SLUG } });
  await db.$disconnect();
});

describe("a conversation between two people", () => {
  it.each(["ann", "bea"] as const)("reaches %s, who is in it", async (who) => {
    const got = await shipped(who);
    for (const text of [got.log, got.one]) for (const line of [SECRET, REPLY, OPEN]) expect(text).toContain(line);
  });

  it.each(["cem", "mia"] as const)("does not reach %s, who may open the idea but is not in it", async (who) => {
    const got = await shipped(who);
    for (const text of [got.log, got.one]) {
      expect(text).toContain(OPEN);
      expect(text).not.toContain(SECRET);
      expect(text).not.toContain(REPLY);
      // Nor that the two talked at all: the mark of what Bea has read names Ann.
      expect(text).not.toContain("with:");
    }
  });

  it("does not come out of the token endpoint, whose cursor still moves past it", async () => {
    const request = new Request(`http://x/api/${SLUG}/events?since=0&limit=500`, { headers: { authorization: `Bearer ${token}` } });
    const res = (await GET(request, { params: Promise.resolve({ company: SLUG }) }))!;
    const body = (await res.json()) as { cursor: number; count: number; events: unknown[] };
    const text = JSON.stringify(body);
    expect(text).toContain(OPEN);
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain(REPLY);
    expect(text).not.toContain("with:");
    expect(body.count).toBe(body.events.length);
    expect(body.cursor).toBe((await db.caseEvent.aggregate({ where: { companyId }, _max: { seq: true } }))._max.seq);
  });

  it("stays between the two before the first projection too, when everybody gets the whole log", async () => {
    await db.caseView.deleteMany({ where: { companyId } });
    const text = async (who: Name) => JSON.stringify((await loadLogFor(companyId, { userId: id[who], role: role[who] })).log);
    expect(await text("cem")).toContain(OPEN);
    expect(await text("cem")).not.toContain(SECRET);
    expect(await text("bea")).toContain(SECRET);
  });
});
