// The change mark (lib/db/viewer-changes.ts): another one after everything a viewer's log would show anew, the same one
// after anything they may not open, and never one of another company's.
import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { CaseEventType, EventPayload } from "@/features/cases/events";
import { templateWrites } from "@/features/demo/content";
import { toSeedJson } from "@/features/company/parse";
import { getDb } from "@/lib/db/client";
import { appendEventRow } from "@/lib/db/events";
import { rebuildProjections } from "@/lib/db/projections/case-view";
import { changeMarkFor, draftTally } from "@/lib/db/viewer-changes";
import { loadLogFor } from "@/lib/db/viewer-log";

const session = vi.hoisted(() => ({ viewer: null as null | { userId: string; companyId: string; companySlug: string } }));
vi.mock("@/features/auth/session", () => ({ getViewerFor: async (slug: string) => (session.viewer?.companySlug === slug ? session.viewer : null) }));
import { GET } from "@/app/api/[company]/changes/route";

const db = getDb();
const SLUG = "viewer-changes", OTHER = "viewer-changes-other";
let companyId = "", otherId = "";
const ids = { boss: "", ann: "", ben: "", stranger: "" };

async function company(slug: string, names: [string, string][]): Promise<{ id: string; users: string[] }> {
  const c = await db.company.create({
    data: {
      slug, name: slug, stage: "pilot", openedAt: new Date(), seedJson: toSeedJson(templateWrites("empty", () => crypto.randomUUID()).seedJson) as object, config: { create: {} },
      users: { create: names.map(([name, role]) => ({ name, role, email: `${name.toLowerCase()}@${slug}.example`, dept: "", ini: "XX" })) },
    },
  });
  const users = await db.user.findMany({ where: { companyId: c.id }, select: { id: true, name: true } });
  return { id: c.id, users: names.map(([n]) => users.find((u) => u.name === n)!.id) };
}

async function add(type: CaseEventType, targetId: string | null, payload: EventPayload, userId: string | null, to = companyId): Promise<string> {
  const id = crypto.randomUUID();
  expect((await appendEventRow(to, { id, day: 0, type, actor: "x", targetId, payload }, { actorUserId: userId })).ok).toBe(true);
  return id;
}
const raised = (title: string, extra: EventPayload = {}): EventPayload => ({ title, body: "b", routeId: null, assignee: "Triage desk", fromDept: "PRD", kind: "problem", ...extra });
const mark = (who: keyof typeof ids) => changeMarkFor(companyId, ids[who]);
/** Whose mark changed over `write`, and whose log did: the two must never disagree on somebody who got something new. */
async function changed(write: () => Promise<unknown>) {
  const who = ["boss", "ann", "ben"] as const;
  const look = () => Promise.all(who.map(async (w) => ({ mark: await mark(w), log: JSON.stringify((await loadLogFor(companyId, { userId: ids[w], role: w === "boss" ? "manager" : "member" })).log.events) })));
  const before = await look();
  await write();
  const after = await look();
  return { mark: who.filter((_, i) => before[i].mark !== after[i].mark), log: who.filter((_, i) => before[i].log !== after[i].log) };
}

beforeAll(async () => {
  await db.company.deleteMany({ where: { slug: { in: [SLUG, OTHER] } } });
  const a = await company(SLUG, [["Boss", "manager"], ["Ann", "member"], ["Ben", "member"]]);
  const b = await company(OTHER, [["Stranger", "manager"]]);
  companyId = a.id; otherId = b.id;
  [ids.boss, ids.ann, ids.ben] = a.users; [ids.stranger] = b.users;
  await add("case.raised", "vc-ann", raised("private of Ann", { visibility: "private" }), ids.ann);
  await add("case.raised", "vc-ben", raised("Ben's, open to the leads"), ids.ben);
  await rebuildProjections(companyId);
}, 60_000);
beforeEach(() => { session.viewer = null; });
afterAll(async () => {
  await db.company.deleteMany({ where: { slug: { in: [SLUG, OTHER] } } });
  await db.$disconnect();
});

describe("the change mark", () => {
  it("stays the same while nothing is written, and is each person's own", async () => {
    expect((await changed(async () => {})).mark).toEqual([]);
    const all = [await mark("ann"), await mark("ben"), await mark("boss")];
    expect(new Set(all).size).toBe(3);
  });

  it("tells nobody but its raiser about a private case", async () => {
    expect(await changed(() => add("case.commented", "vc-ann", { text: "note to myself" }, ids.ann))).toEqual({ mark: ["ann"], log: ["ann"] });
  });

  it("tells those who may open a case about a new event on it", async () => {
    const r = await changed(() => add("case.commented", "vc-ben", { text: "more" }, ids.ben));
    expect(r.mark).toEqual(r.log);
    expect(r.mark).toContain("ben");
    expect(r.mark).not.toContain("ann");
  });

  it("tells those who may open a case about its project, a draft of a provisional yes included", async () => {
    let run = "";
    const yes = await changed(async () => { run = await add("case.provisional", "vc-ben", { steps: [], reason: "try it" } as EventPayload, ids.boss); });
    expect(yes.mark).toEqual(expect.arrayContaining(yes.log));
    const draft = await changed(() => add("project.goal", `p_${run}`, { goal: "g" } as EventPayload, ids.boss));
    expect(draft.mark).toEqual(expect.arrayContaining(draft.log));
    expect(draft.mark).toContain("ben");
    expect(draft.mark).not.toContain("ann");
  });

  it("looks a draft's events up without a join, so its time never hangs on how well Postgres has counted the rows", async () => {
    const plan = await db.$queryRaw<{ "QUERY PLAN": string }[]>(Prisma.sql`EXPLAIN ${draftTally(companyId, [ids.ben])}`);
    const text = plan.map((row) => row["QUERY PLAN"]).join("\n");
    // The drafts first (an InitPlan, run once), the viewer's cases hashed.
    expect(text).toMatch(/InitPlan/);
    expect(text.match(/hashed SubPlan/g)).toHaveLength(1);
    expect(text).not.toMatch(/Nested Loop|Join/);
  });

  it("tells everybody about what everybody gets", async () => {
    expect((await changed(() => add("idea.cosigned", "some-idea", {}, ids.ben))).mark).toEqual(["boss", "ann", "ben"]);
  });

  it("tells a person about their own notices, unread and read", async () => {
    let id = "";
    const came = await changed(async () => {
      id = (await db.outboxMessage.create({ data: { companyId, recipientUserId: ids.ann, channel: "inapp", template: "loop.case.handed", subject: "s", text: "t", status: "sent", key: crypto.randomUUID(), locale: "en" } })).id;
    });
    expect(came.mark).toEqual(["ann"]);
    expect((await changed(() => db.outboxMessage.update({ where: { id, companyId }, data: { readAt: new Date() } }))).mark).toEqual(["ann"]);
  });

  it("knows nothing of another company", async () => {
    const theirs = await changeMarkFor(otherId, ids.stranger);
    expect((await changed(() => add("case.raised", "vc-other", raised("elsewhere"), ids.stranger, otherId))).mark).toEqual([]);
    expect(await changeMarkFor(otherId, ids.stranger)).not.toBe(theirs);
  });
});

describe("GET /api/[company]/changes", () => {
  const get = (slug: string) => GET(new Request("http://localhost/"), { params: Promise.resolve({ company: slug }) });

  it("answers the session's own mark, uncached", async () => {
    session.viewer = { userId: ids.ann, companyId, companySlug: SLUG };
    const r = await get(SLUG);
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.text()).toBe(await mark("ann"));
  });

  it("answers 404 without a session, and for a company the session is not for", async () => {
    expect((await get(SLUG)).status).toBe(404);
    session.viewer = { userId: ids.ann, companyId, companySlug: SLUG };
    expect((await get(OTHER)).status).toBe(404);
    expect((await get("no-such-company")).status).toBe(404);
  });
});
