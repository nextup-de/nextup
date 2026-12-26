// After a write the browser gets only what is new for its person (server/shell-news.ts). Here everybody of two companies writes in turn, and each
// time what their browser had, with the news, must be what a full load gives then: the log in its order, the seed, the facts and the mark.
// Where the server is not sure it must say so, by sending no news.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/features/auth/session";
import type { EventLog, EventPayload } from "@/features/cases/events";
import { reduce } from "@/features/cases/reducer";
import { withNews, type ShellHeld } from "@/features/cases/shell-news";
import type { Seed } from "@/features/company/types";
import { getDb } from "@/lib/db/client";
import { changeMarkFor } from "@/lib/db/viewer-changes";
import { seedFor } from "@/server/company-seed";
import { invalidateFlags } from "@/server/flags";
import { shellDataFor, shellStampFor } from "@/server/shell-data";
import { generateMusterwerk } from "../../prisma/generators/musterwerk";
import { HANDLE, makeCompany, NAME, raise, viewerOf, type Company, type Who } from "./anonymous-company";

let viewer: Viewer | null = null;
const page = vi.hoisted(() => ({ loads: 0, meanwhile: null as null | (() => Promise<unknown>) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => { page.loads++; } }));
vi.mock("@/features/auth/session", () => ({ getViewerFor: vi.fn(async (slug: string) => (viewer && viewer.companySlug === slug ? viewer : null)) }));
vi.mock("@/lib/db/events", async (load) => {
  const real = await load<typeof import("@/lib/db/events")>();
  return {
    ...real,
    appendEventRow: async (...a: Parameters<typeof real.appendEventRow>) => {
      const other = page.meanwhile;
      page.meanwhile = null;
      const done = await real.appendEventRow(...a);
      await other?.(); // what somebody else does right after this write, before its news are read
      return done;
    },
  };
});

const { appendEventAction } = await import("@/server/actions/events");
const { appendEventRow } = await import("@/lib/db/events");
type Type = Parameters<typeof appendEventAction>[0]["type"];
type Browser = { log: EventLog; seed: Seed; held: ShellHeld };

const db = getDb();
beforeEach(() => { page.loads = 0; page.meanwhile = null; });
beforeAll(() => { process.env.AUTH_SECRET ??= "shell-news-secret-0123456789abcdef"; });
afterAll(async () => {
  await db.company.deleteMany({ where: { slug: { in: ["shell-news", "shell-news-big"] } } });
  await db.$disconnect();
});

/** What the layout hands this person's browser on a full load. */
async function fullLoad(who: Viewer): Promise<Browser> {
  const full = await seedFor(who.companySlug);
  const held = { stamp: await shellStampFor(who, full), mark: await changeMarkFor(who.companyId, who.userId) };
  const { log, seed } = await shellDataFor(who, full);
  return { log: log!, seed, held };
}
const sorted = (seed: Seed): Seed => ({ ...seed, viewerFacts: { lineCases: [...seed.viewerFacts!.lineCases].sort(), ruleApprovals: seed.viewerFacts!.ruleApprovals } });

/** One write from this browser. "news": it got them, and has now what a full load gives. "load": the page is loaded again. */
async function click(who: Viewer, has: Browser, type: Type, target: string, payload: EventPayload = {}): Promise<{ did: "news" | "load" | "refused"; why?: string; now: Browser }> {
  viewer = who;
  page.loads = 0;
  const res = await appendEventAction({ slug: who.companySlug, id: crypto.randomUUID(), type, target, payload, held: has.held });
  const now = await fullLoad(who);
  if (!res.ok) return { did: "refused", why: res.error, now };
  if (!res.news) {
    expect(page.loads, "a write without news loads the page again").toBeGreaterThan(0);
    return { did: "load", now };
  }
  expect(page.loads).toBe(0);
  const mine = withNews(has.log, has.seed, res.news);
  const what = `${type} on ${target} by ${who.name}`;
  expect(mine.log, what).toEqual(now.log);
  expect(sorted(mine.seed), what).toEqual(sorted(now.seed));
  expect({ ...has.held, mark: res.news.mark }, what).toEqual(now.held);
  expect(res.news.added.length, what).toBe(1);
  return { did: "news", now: { ...mine, held: { ...has.held, mark: res.news.mark } } };
}

describe("a small company with a member under a handle", () => {
  let co: Company;
  const has = new Map<Who, Browser>();
  const did: string[] = [];
  const send = async (who: Who, type: Type, target: string, payload: EventPayload = {}) => {
    const v = viewerOf(co, who);
    const r = await click(v, has.get(who) ?? (await fullLoad(v)), type, target, payload);
    expect(r.why, `${type} on ${target} by ${who}`).toBeUndefined();
    did.push(`${who} ${type} ${r.did}`);
    // Everybody else's tab polls and loads again; the writer's goes on with its news.
    has.clear();
    has.set(who, r.now);
    return r.did;
  };

  beforeAll(async () => { co = await makeCompany("shell-news"); }, 60_000);

  it("gives everybody the news of what they write, over an idea's whole way", async () => {
    // The first case of a company: no CaseView rows before it, so nothing is certain yet.
    expect(await send("jonas", "case.raised", "c-anon", raise("Under the handle", { visibility: "everyone" }))).toBe("load");
    const way: [Who, Type, string, EventPayload?][] = [
      ["jonas", "case.commented", "c-anon", { text: "One more thing" }],
      ["jonas", "case.raised", "c-line", raise("Under the handle, no choice")],
      ["jonas", "case.raised", "c-named", raise("By name", { visibility: "everyone", asName: true })],
      ["kim", "case.raised", "c-kim", raise("Somebody else's", { visibility: "everyone" })],
      ["kim", "case.raised", "c-private", raise("Only for me", { visibility: "private" })],
      ["kim", "case.commented", "c-private", { text: "Still only for me" }],
      ["kim", "case.raised", "c-follows", raise("Again", { visibility: "everyone", follows: "c-kim" })],
      ["jonas", "case.commented", "c-kim", { text: "Same on my line" }],
      ["jonas", "case.affected", "c-kim", { why: "Every shift" }],
      ["mira", "case.followed", "c-kim"],
      ["lars", "case.read", "c-anon"],
      ["lars", "case.asked", "c-anon", { text: "Which line?" }],
      ["jonas", "case.answered", "c-anon", { text: "Line 3" }],
      ["lars", "case.linked", "c-anon", { to: "c-kim" }],
      ["lars", "case.commented", "c-kim", { text: "Between us two", withUserId: "kim" }],
      ["lars", "case.step.added", "c-anon", { stepKind: "ask", title: "What does it cost?", to: HANDLE, toUserId: "raiser" }],
      ["lars", "case.discussion", "c-named", { invited: ["Kim Weber"], invitedUserIds: ["kim"], missing: "The cost" }],
      ["lars", "case.decided", "c-kim", { answer: "yes", projectId: "p-kim", lead: "Lars Sander", leadUserId: "lars", title: "The project" }],
      ["lars", "project.member", "p-kim", { name: NAME, userId: "jonas", on: true }],
      ["jonas", "project.commented", "p-kim", { text: "Happy to help" }],
      ["lars", "project.step.added", "p-kim", { stepId: "s1", text: "Measure it", owner: NAME, ownerUserId: "jonas" }],
      ["jonas", "project.step.moved", "p-kim", { stepId: "s1", to: "doing" }],
      ["lars", "project.baseline", "p-kim", { none: true, why: "Nothing to count" }],
      ["lars", "project.started", "p-kim"],
      ["lars", "case.decided", "c-named", { answer: "yes", projectId: "p-draft", lead: "Dana Vogel", leadUserId: "dana", title: "A draft", draft: true, raiserNote: "Thank you" }],
      ["dana", "project.lead.answered", "p-draft", { take: true }],
      ["dana", "project.invited", "p-draft", { userId: "kim", role: "member" }],
      ["dana", "project.goal", "p-draft", { goal: "Fewer stops", doneWhen: "Three weeks without one" }],
      ["lars", "case.decided", "c-line", { answer: "no", category: "no-budget", reason: "Too dear for this year, and nothing we know of would make it cheaper.", changeIf: "Half the price" }],
      ["jonas", "case.appealed", "c-line", { text: "Look again: the price was for ten, we need one." }],
      ["lars", "case.merged", "c-follows", { into: "c-kim", note: "The same" }],
    ];
    const ids: Record<string, string> = { ...co.user };
    for (const [who, type, target, payload = {}] of way) {
      const real = { ...payload } as Record<string, unknown>;
      for (const k of ["withUserId", "leadUserId", "userId", "ownerUserId"]) if (typeof real[k] === "string") real[k] = ids[real[k]] ?? real[k];
      if (Array.isArray(real.invitedUserIds)) real.invitedUserIds = (real.invitedUserIds as string[]).map((k) => ids[k]);
      if (real.toUserId === "raiser") real.toUserId = (await fullLoad(viewerOf(co, who))).log.events.find((e) => e.type === "case.raised" && e.target === target)!.actorUserId;
      await send(who, type, target, real as EventPayload);
    }
    // Loads are right only where who may open what has changed, or could have.
    expect(did.filter((x) => x.endsWith("load"))).toEqual([
      "jonas case.raised load", // the company's first
    ]);
  }, 120_000);

  it("loads the page when somebody else wrote before or meanwhile", async () => {
    const kim = viewerOf(co, "kim"), had = await fullLoad(kim);
    const row = (id: string, target: string) => ({ id, day: 0, type: "case.commented" as const, actor: "Mira Hartmann", targetId: target, payload: { text: "Me too" } });
    const other = (target: string) => appendEventRow(co.id, row(crypto.randomUUID(), target), { actorUserId: co.user.mira });
    await other("c-anon");
    expect((await click(kim, had, "case.commented", "c-kim", { text: "a" })).did).toBe("load");

    // Right after the write, on another idea: the news would hide it from the next poll.
    const again = await fullLoad(kim);
    page.meanwhile = () => other("c-anon");
    expect((await click(kim, again, "case.commented", "c-kim", { text: "b" })).did).toBe("load");
  });

  it("loads the page when the rest of the shell is another one", async () => {
    const kim = viewerOf(co, "kim"), had = await fullLoad(kim);
    await db.routingRule.updateMany({ where: { companyId: co.id, key: "r-quality" }, data: { type: "Quality and safety" } });
    expect((await click(kim, had, "case.commented", "c-kim", { text: "c" })).did).toBe("load");
    const seen = await fullLoad(kim);
    await db.featureFlag.updateMany({ where: { companyId: co.id, key: "discussion" }, data: { enabled: false } });
    invalidateFlags(co.slug);
    expect((await click(kim, seen, "case.commented", "c-kim", { text: "d" })).did).toBe("load");
  });

  it("loads the page when the write takes the idea out of the writer's sight", async () => {
    // Raised for a department only; the desk passes it on to a seat outside its own line.
    const mira = viewerOf(co, "mira");
    await click(viewerOf(co, "jonas"), await fullLoad(viewerOf(co, "jonas")), "case.raised", "c-hand", raise("For the desk"));
    const before = reduce((await fullLoad(mira)).seed, (await fullLoad(mira)).log).cases.map((c) => c.id);
    expect(before).toContain("c-hand");
    const lars = viewerOf(co, "lars"), had = await fullLoad(lars);
    const r = await click(lars, had, "case.handed", "c-hand", { to: "Dana Vogel", toRoleHolderId: co.seat.dana, why: "This belongs to your desk" });
    expect(r.why).toBeUndefined();
    const still = r.now.log.events.some((e) => e.target === "c-hand");
    expect(r.did).toBe(still ? "news" : "load");
  });

  it("never puts another person's idea into somebody's news", async () => {
    const kim = viewerOf(co, "kim");
    viewer = kim;
    const has = await fullLoad(kim);
    const hidden = (await db.caseEvent.findMany({ where: { companyId: co.id, type: "case.raised" }, select: { targetId: true } }))
      .map((e) => e.targetId!).filter((id) => !has.log.events.some((e) => e.target === id));
    expect(hidden.length).toBeGreaterThan(0);
    for (const target of hidden) {
      const res = await appendEventAction({ slug: co.slug, id: crypto.randomUUID(), type: "case.commented", target, payload: { text: "x" }, held: has.held });
      expect(res.ok).toBe(false);
    }
  });
});

describe("a generated company", () => {
  const slug = "shell-news-big";
  let companyId = "";
  beforeAll(async () => { ({ companyId } = await generateMusterwerk(db, { slug, people: 200, weeks: 12, seed: 5, now: new Date() })); }, 180_000);

  const at = <T>(list: readonly T[], i: number): T | undefined => list[(i * 7919) % Math.max(1, list.length)];
  /** What a person of any role may try on a case they have. */
  function tries(b: Browser, i: number, userId: string): [Type, string, EventPayload][] {
    const S = reduce(b.seed, b.log);
    const seats = new Set(b.seed.seats.filter((s) => s.userId === userId).map((s) => s.id));
    // Their own desk and project first: there they may do more than read.
    const open = S.cases.filter((x) => x.open), onDesk = open.filter((x) => x.assigneeSeatId !== null && seats.has(x.assigneeSeatId));
    const running = S.projects.filter((x) => !x.closed), leads = running.filter((x) => x.leadUserId === userId);
    const c = at(onDesk, i) ?? at(open, i), d = at(S.cases, i + 1), p = at(leads, i) ?? at(running, i);
    const seat = at(b.seed.seats.filter((s) => s.userId), i);
    return [
      ...(c ? [
        ["case.commented", c.id, { text: "One more thing" }], ["case.followed", c.id, {}], ["case.affected", c.id, { why: "Here too" }],
        ["case.asked", c.id, { text: "Which line?" }], ["case.costed", c.id, { eur: 1200, basis: "A guess" }],
        ["case.handed", c.id, { to: seat?.label, toRoleHolderId: seat?.id, why: "This belongs to your desk" }],
        ["case.decided", c.id, i % 2 ? { answer: "no", category: "no-budget", reason: "Too dear for this year, and nothing we know of would make it cheaper.", changeIf: "Half the price" } : { answer: "yes", projectId: `sn-${i}`, lead: seat?.label, leadUserId: seat?.userId, title: "New", draft: true }],
      ] as [Type, string, EventPayload][] : []),
      ...(d ? [["case.commented", d.id, { text: "An old one" }]] as [Type, string, EventPayload][] : []),
      ...(p ? [
        ["project.commented", p.id, { text: "Good" }], ["project.step.added", p.id, { stepId: `st-${i}`, text: "A step" }],
        ["project.update", p.id, { text: "On our way", week: S.day }], ["project.baseline", p.id, { none: true, why: "No number" }], ["project.started", p.id, {}],
      ] as [Type, string, EventPayload][] : []),
      ["case.raised", `sn-raise-${i}`, { title: `New ${i}`, body: "b", kind: "idea", assignee: "x", routeId: at(b.seed.routes, i)?.id ?? null, ...(i % 3 ? {} : { visibility: "private" as const }) }],
    ];
  }

  it.each(["member", "leader", "manager"] as const)("gives a %s the news of every kind of write, equal to a full load", async (role) => {
    const people = await db.user.findMany({ where: { companyId, role, active: true }, orderBy: { id: "asc" } });
    const seen = { news: 0, load: 0, refused: 0 }, types = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const u = at(people, i)!;
      const who: Viewer = { userId: u.id, companyId, companySlug: slug, name: u.name, handle: u.handle, role, epoch: 0, issuedAt: 0 };
      let has = await fullLoad(who);
      for (const [type, target, payload] of tries(has, i, u.id)) {
        const r = await click(who, has, type, target, payload);
        seen[r.did]++;
        if (r.did === "news") types.add(type);
        has = r.now;
      }
    }
    if (process.env.SHOW) console.log(role, JSON.stringify(seen), [...types].join(" "));
    expect(types.size, JSON.stringify(seen)).toBeGreaterThan(3);
    expect(seen.news, JSON.stringify(seen)).toBeGreaterThan(seen.load * 3);
  }, 300_000);

  it("loads the page when the window is full and a new idea puts the oldest out", async () => {
    const u = await db.user.findFirstOrThrow({ where: { companyId, role: "manager", active: true }, orderBy: { id: "asc" } });
    const who: Viewer = { userId: u.id, companyId, companySlug: slug, name: u.name, handle: u.handle, role: "manager", epoch: 0, issuedAt: 0 };
    const rows = await db.caseView.findMany({ where: { companyId, open: true }, take: 1 });
    const { updatedAt, ...like } = rows[0];
    void updatedAt;
    await db.caseView.createMany({ data: Array.from({ length: 520 }, (_, i) => ({ ...like, caseId: `filler-${i}`, accessKeys: ["all"] })) });
    const has = await fullLoad(who);
    const known = has.log.events.find((e) => e.type === "case.raised")!.target!;
    expect((await click(who, has, "case.commented", known, { text: "Already in" })).did).toBe("news");
    const again = await fullLoad(who);
    expect((await click(who, again, "case.raised", "sn-last", { title: "One too many", body: "b", kind: "idea", assignee: "x", routeId: null })).did).toBe("load");
  }, 120_000);
});
