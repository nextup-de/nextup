// Two people act on one case at the same moment: appendEventAction and a Teams card check against the log and write in
// a later transaction, so the check is made again under the case's lock (lib/db/case-lock.ts recheckLocked).
import { AsyncLocalStorage } from "node:async_hooks";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/features/auth/session";
import { translate } from "@/i18n";
import { getDb } from "@/lib/db/client";
import { companySeed } from "@/lib/db/companies";
import { insertEventRows, withCaseLock } from "@/lib/db/case-lock";
import { appendEventRow } from "@/lib/db/events";
import { company } from "./clock-company";

const viewer = new AsyncLocalStorage<Viewer>();
/** How many must have passed their first check before any of them goes on to write. */
let together = 0;
let waiting: (() => void)[] = [];

vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/features/auth/session", () => ({ getViewerFor: async () => viewer.getStore() ?? null }));
// stampAudience is the first thing the action does after its check.
vi.mock("@/server/audience", async (actual) => {
  const real = await actual<typeof import("@/server/audience")>();
  return {
    ...real,
    stampAudience: async (...args: Parameters<typeof real.stampAudience>) => {
      if (together > 0) {
        await new Promise<void>((go) => {
          waiting.push(go);
          if (waiting.length >= together) waiting.splice(0).forEach((f) => f());
        });
      }
      return real.stampAudience(...args);
    },
  };
});

const { appendEventAction } = await import("@/server/actions/events");
const { handleSubmit } = await import("@/server/teams/card-actions");

const db = getDb();
const SLUG = "decide-together";
const DECIDED = translate("en", "cases.permAlreadyDecided");
const REASON = "Not in this year's budget, please ask again next year";
const YES = { answer: "yes" as const };
const NO = { answer: "no" as const, reason: REASON, changeIf: "A cheaper offer" };
let companyId = "";
let desk = { routeId: "", seatId: "" };
let seed: Awaited<ReturnType<typeof companySeed>>;
let who: { raiser: Viewer; owner: Viewer; manager: Viewer };

const send = (by: Viewer, target: string, type: string, payload: Record<string, unknown>, id: string = crypto.randomUUID()) =>
  viewer.run(by, () => appendEventAction({ slug: SLUG, id, type: type as "case.decided", target, payload }));
const atOnce = <T>(...acts: (() => Promise<T>)[]) => {
  together = acts.length;
  return Promise.all(acts.map((a) => a()));
};
const stored = (target: string, types: string[]) =>
  db.caseEvent.findMany({ where: { companyId, targetId: target, type: { in: types } }, orderBy: { seq: "asc" }, select: { type: true, actorUserId: true } });
async function raise(id: string) {
  const r = await appendEventRow(
    companyId,
    { id: `${id}-raised`, day: 0, type: "case.raised", actor: who.raiser.name, targetId: id, payload: { title: id, routeId: desk.routeId, assigneeRoleHolderId: desk.seatId } },
    { actorUserId: who.raiser.userId },
  );
  expect(r.ok).toBe(true);
}

beforeAll(async () => {
  await db.company.deleteMany({});
  companyId = (await company(SLUG, "sandbox")).id;
  const row = await db.company.findUniqueOrThrow({ where: { id: companyId } });
  seed = await companySeed({ id: row.id, seedJson: row.seedJson, stage: row.stage });
  const person = async (where: { id: string } | { name: string }, role: Viewer["role"]): Promise<Viewer> => {
    const u = await db.user.findFirstOrThrow({ where: { companyId, ...where } });
    return { userId: u.id, companyId, companySlug: SLUG, name: u.name, handle: null, role, epoch: 0, issuedAt: 0 };
  };
  const route = seed.routes.find((r) => seed.seats.some((s) => s.id === r.ownerSeatId && s.userId !== null))!;
  desk = { routeId: route.id, seatId: route.ownerSeatId! };
  const boss = await db.user.create({ data: { companyId, name: "Second Manager", email: "second@decide.example", role: "manager" } });
  who = {
    raiser: await person({ name: "J. Schmidt" }, "member"),
    owner: await person({ id: seed.seats.find((s) => s.id === route.ownerSeatId)!.userId! }, "leader"),
    manager: await person({ id: boss.id }, "manager"),
  };
});
beforeEach(() => {
  together = 0;
  waiting = [];
});
afterAll(async () => {
  await db.company.deleteMany({});
  await db.$disconnect();
});

describe("two people at the same moment", () => {
  it("a yes and a no: one is stored, the other person hears it is decided", async () => {
    await raise("c-yes-no");
    const out = await atOnce(() => send(who.owner, "c-yes-no", "case.decided", YES), () => send(who.manager, "c-yes-no", "case.decided", NO));
    expect(await stored("c-yes-no", ["case.decided"])).toHaveLength(1);
    expect(out.filter((r) => r.ok)).toHaveLength(1);
    expect(out.find((r) => !r.ok)).toEqual({ ok: false, error: DECIDED });
  });

  it("the raiser takes the idea back in two tabs: once", async () => {
    await raise("c-back");
    const back = () => send(who.raiser, "c-back", "case.withdrawn", {});
    const out = await atOnce(back, back);
    expect(await stored("c-back", ["case.withdrawn"])).toHaveLength(1);
    expect(out.filter((r) => r.ok)).toHaveLength(1);
  });

  it("comments do not get in each other's way", async () => {
    await raise("c-talk");
    const out = await atOnce(...[1, 2, 3, 4].map((n) => () => send(n % 2 ? who.owner : who.manager, "c-talk", "case.commented", { text: `Point ${n}` })));
    expect(out).toEqual(Array(4).fill({ ok: true }));
    expect(await stored("c-talk", ["case.commented"])).toHaveLength(4);
  });

  it("the same event sent twice is stored once and is no error for either", async () => {
    await raise("c-twice");
    const twice = () => send(who.owner, "c-twice", "case.decided", YES, "e-decide-twice");
    expect(await atOnce(twice, twice)).toEqual([{ ok: true }, { ok: true }]);
    expect(await stored("c-twice", ["case.decided"])).toHaveLength(1);
  });

  it("a Teams card answered while the app's decision commits is refused", async () => {
    await raise("c-card");
    const co = { id: companyId, slug: SLUG, stage: "sandbox" } as Parameters<typeof handleSubmit>[0];
    const person = { id: who.owner.userId, name: who.owner.name, handle: null, role: "leader" } as Parameters<typeof handleSubmit>[1];
    const card = { id: "act-card", value: { kind: "answer", caseId: "c-card", cardId: "x", answer: "yes" } } as unknown as Parameters<typeof handleSubmit>[2];
    let answer: ReturnType<typeof handleSubmit> | undefined;
    await withCaseLock(companyId, seed, "c-card", async (tx) => {
      answer = handleSubmit(co, person, card, "en");
      await new Promise((r) => setTimeout(r, 1000)); // the card's first check passes: nothing is committed yet
      await insertEventRows(tx, companyId, [{ id: "e-app-first", type: "case.decided", actor: who.manager.name, actorUserId: who.manager.userId, targetId: "c-card", payload: NO }]);
    });
    expect(JSON.stringify(await answer)).toContain(DECIDED);
    expect(await stored("c-card", ["case.decided"])).toEqual([{ type: "case.decided", actorUserId: who.manager.userId }]);
  });
});
