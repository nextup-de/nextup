// An id made for one idea comes back as the person's own: what is stored has the real id, whoever wrote, and an id from another idea, a made-up one
// or one for an idea the viewer may not open is refused like a person nobody knows.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/features/auth/session";
import type { CaseEvent, EventPayload } from "@/features/cases/events";
import { translate } from "@/i18n";
import { getDb } from "@/lib/db/client";
import { companySeed } from "@/lib/db/companies";
import { shellDataFor } from "@/server/shell-data";
import { handleSubmit } from "@/server/teams/card-actions";
import { cardIdFor } from "@/server/veil";
import { HANDLE, makeCompany, NAME, raise, viewerOf, type Company, type Who } from "./anonymous-company";

let viewer: Viewer | null = null;
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/features/auth/session", () => ({ getViewerFor: vi.fn(async (slug: string) => (viewer && viewer.companySlug === slug ? viewer : null)) }));

const { appendEventAction } = await import("@/server/actions/events");
type Type = Parameters<typeof appendEventAction>[0]["type"];
const db = getDb();
let co: Company;
const NOBODY = { ok: false, error: translate("en", "cases.actionNoPerson") };

function send(who: Who, type: Type, target: string, payload: EventPayload = {}, id: string = crypto.randomUUID()) {
  viewer = viewerOf(co, who);
  return appendEventAction({ slug: co.slug, id, type, target, payload });
}
async function events(who: Who): Promise<CaseEvent[]> {
  const row = await db.company.findUniqueOrThrow({ where: { id: co.id }, select: { id: true, seedJson: true, stage: true } });
  return (await shellDataFor(viewerOf(co, who), await companySeed(row))).log!.events;
}
/** The id this person's browser has for whoever raised the idea. */
const raiserIn = async (who: Who, caseId: string) => String((await events(who)).find((e) => e.type === "case.raised" && e.target === caseId)!.actorUserId);
const stored = async (id: string) => {
  const row = await db.caseEvent.findFirstOrThrow({ where: { companyId: co.id, id }, select: { actor: true, actorUserId: true, payload: true } });
  return { ...row, payload: row.payload as EventPayload };
};
/** Sends it, and gives back what was stored. */
async function kept(who: Who, type: Type, target: string, payload: EventPayload) {
  const id = crypto.randomUUID();
  expect(await send(who, type, target, payload, id)).toEqual({ ok: true });
  return stored(id);
}

beforeAll(async () => {
  process.env.AUTH_SECRET ??= "anonymous-ids-secret-0123456789abcdef";
  co = await makeCompany("anon-back");
  for (const [id, choice] of [["c-one", "everyone"], ["c-two", "everyone"], ["c-secret", "private"]] as const) {
    expect(await send("jonas", "case.raised", id, raise(id, { visibility: choice }))).toEqual({ ok: true });
  }
  expect(await send("kim", "case.commented", "c-one", { text: "Same here" })).toEqual({ ok: true });
}, 60_000);

afterAll(async () => {
  await db.company.deleteMany({ where: { slug: "anon-back" } });
  await db.$disconnect();
});

describe("comes back as the person's own", () => {
  it("in a private conversation with the raiser, and in the mark of what was read", async () => {
    const id = await raiserIn("lars", "c-one");
    expect(id).toMatch(/^anon_[0-9a-f]{32}$/);
    expect((await kept("lars", "case.commented", "c-one", { text: "Which line?", withUserId: id })).payload.withUserId).toBe(co.user.jonas);
    expect((await kept("lars", "case.chat.seen", "c-one", { chat: "with:" + id, upTo: "x" })).payload.chat).toBe("with:" + co.user.jonas);
    // The raiser answers under the handle, and Lars gets it under the same id.
    expect((await kept("jonas", "case.commented", "c-one", { text: "Line 3", withUserId: co.user.lars })).actor).toBe(HANDLE);
    const lines = (await events("lars")).filter((e) => e.target === "c-one" && e.payload.withUserId !== undefined);
    expect(lines.map((e) => [e.actorUserId, e.payload.withUserId])).toEqual([[co.user.lars, id], [id, co.user.lars]]);
  });

  it("as whom a step asks: the raiser, and a check with somebody who commented under a handle", async () => {
    const id = await raiserIn("lars", "c-one");
    const kim = String((await events("lars")).find((e) => e.target === "c-one" && e.type === "case.commented" && e.payload.text === "Same here")!.actorUserId);
    expect((await kept("lars", "case.step.added", "c-one", { stepKind: "ask", title: "Which line?", toUserId: id, to: HANDLE })).payload).toMatchObject({ to: HANDLE, toUserId: co.user.jonas });
    // Whatever name goes along, the handle is stored: a guess is never confirmed.
    expect((await kept("lars", "case.step.added", "c-one", { stepKind: "check", title: "Is it so?", toUserId: kim, to: NAME })).payload).toMatchObject({ to: "Anonymous #5512", toUserId: co.user.kim });
  });

  it("as somebody invited to the discussion", async () => {
    const kim = String((await events("lars")).find((e) => e.target === "c-one" && e.payload.text === "Same here")!.actorUserId);
    const got = await kept("lars", "case.discussion", "c-one", { missing: "Numbers", invited: ["Anonymous #5512", "Dana Vogel"], invitedUserIds: [kim, co.user.dana], days: 5 });
    expect(got.payload.invitedUserIds).toEqual([co.user.kim, co.user.dana]);
    const shown = (await events("mira")).find((e) => e.type === "case.discussion")!;
    expect(JSON.stringify(shown)).not.toContain(co.user.kim);
    expect(shown.payload.invitedUserIds![1]).toBe(co.user.dana);
  });

  it("from a reply on a Teams card", async () => {
    const [company, person] = [{ id: co.id, slug: co.slug, stage: "pilot" }, { id: co.user.lars, name: "Lars Sander", handle: null, role: "leader" }] as unknown as [Parameters<typeof handleSubmit>[0], Parameters<typeof handleSubmit>[1]];
    const reply = (id: string, withUserId: string) =>
      handleSubmit(company, person, { id, value: { kind: "message", caseId: "c-one", cardId: "m1", text: "From Teams", withUserId } } as unknown as Parameters<typeof handleSubmit>[2], "en");
    expect(JSON.stringify(await reply("t1", cardIdFor(co.id, "c-two", co.user.jonas)))).toContain(NOBODY.error);
    await reply("t2", cardIdFor(co.id, "c-one", co.user.jonas));
    // A card from before carries the real id: the line still goes to the handle.
    await reply("t3", co.user.jonas);
    const rows = await db.caseEvent.findMany({ where: { companyId: co.id, source: "teams" }, select: { payload: true } });
    expect(rows.map((r) => (r.payload as EventPayload).withUserId)).toEqual([co.user.jonas, co.user.jonas]);
    const shown = (await events("lars")).filter((e) => e.payload.text === "From Teams");
    expect(shown.map((e) => e.payload.withUserId)).toEqual([cardIdFor(co.id, "c-one", co.user.jonas), cardIdFor(co.id, "c-one", co.user.jonas)]);
  });
});

describe("somebody written to by name", () => {
  it("answers by name, and neither side's data says whose handle it is", async () => {
    await kept("kim", "case.commented", "c-two", { text: "Jonas, is this your line?", withUserId: co.user.jonas });
    const answer = await kept("jonas", "case.commented", "c-two", { text: "It is", withUserId: co.user.kim });
    expect(answer.actor).toBe(NAME);
    const lines = (await events("kim")).filter((e) => e.target === "c-two" && e.payload.withUserId !== undefined);
    expect(lines.map((e) => [e.actor, e.actorUserId])).toEqual([["Anonymous #5512", co.user.kim], [NAME, co.user.jonas]]);
    expect(JSON.stringify(lines)).not.toContain("withHandle");
    expect(await raiserIn("kim", "c-two")).not.toBe(co.user.jonas);
  });
});

describe("a guess is never confirmed", () => {
  // Whoever suspects somebody sends their real id into the idea and looks whether it comes back as the raiser's.
  const GUESSES: [string, Type, (id: string) => EventPayload][] = [
    ["beside the handle", "case.step.added", (id) => ({ stepKind: "check", title: "Is it him?", toUserId: id, to: HANDLE })],
    ["beside a name", "case.step.added", (id) => ({ stepKind: "check", title: "Is it him?", toUserId: id, to: "Whoever" })],
    ["without a label", "case.step.added", (id) => ({ stepKind: "check", title: "Is it him?", toUserId: id })],
    ["as the text of a comment", "case.commented", (id) => ({ text: id })],
    ["in a private line", "case.commented", (id) => ({ text: "Is it you?", withUserId: id })],
    ["in the mark of what was read", "case.chat.seen", (id) => ({ chat: "with:" + id, upTo: "x" })],
  ];
  it.each(GUESSES)("%s", async (_how, type, payload) => {
    const mine = crypto.randomUUID();
    await send("lars", type, "c-two", payload(co.user.jonas), mine); // stored or refused: both are fine
    const got = await events("lars");
    expect(JSON.stringify(got.filter((e) => e.id === mine))).not.toContain(await raiserIn("lars", "c-two"));
  });
});

describe("refused like a person nobody knows", () => {
  const FIELDS: [string, Type, (id: string) => EventPayload][] = [
    ["a private conversation", "case.commented", (id) => ({ text: "Hello", withUserId: id })],
    ["a mark of what was read", "case.chat.seen", (id) => ({ chat: "with:" + id, upTo: "x" })],
    ["a check", "case.step.added", (id) => ({ stepKind: "check", title: "Is it so?", toUserId: id, to: HANDLE })],
    ["an approval", "case.step.added", (id) => ({ stepKind: "approval", toUserId: id, to: HANDLE })],
    ["an invitation", "case.discussion", (id) => ({ missing: "Numbers", invited: [HANDLE], invitedUserIds: [id], days: 5 })],
  ];
  it.each(FIELDS)("%s with another idea's id, a made-up one or an unknown person", async (_what, type, payload) => {
    const before = await db.caseEvent.count({ where: { companyId: co.id } });
    const foreign = cardIdFor("another-company", "c-two", co.user.jonas);
    for (const id of [await raiserIn("lars", "c-one"), "anon_" + "0".repeat(32), foreign, "nobody"]) expect(await send("lars", type, "c-two", payload(id))).toEqual(NOBODY);
    expect(await db.caseEvent.count({ where: { companyId: co.id } })).toBe(before);
  });

  it("an approval by the raiser, whose id is right: an approver is named by their seat", async () => {
    expect(await send("lars", "case.step.added", "c-two", { stepKind: "approval", toUserId: await raiserIn("lars", "c-two"), to: HANDLE })).toEqual(NOBODY);
  });

  it("an idea the viewer may not open, right id or not, like one that is not there", async () => {
    const line = (id: string) => ({ text: "Hello", withUserId: id });
    const closed = await send("kim", "case.commented", "c-secret", line(cardIdFor(co.id, "c-secret", co.user.jonas)));
    expect(closed).toEqual(await send("kim", "case.commented", "c-secret", line("anon_" + "0".repeat(32))));
    expect(closed).toEqual({ ok: false, error: translate("en", "cases.permNoCase") });
  });

  it("and no such id is ever stored", async () => {
    const rows = await db.caseEvent.findMany({ where: { companyId: co.id }, select: { actorUserId: true, payload: true } });
    expect(rows.length).toBeGreaterThan(8);
    expect(JSON.stringify(rows)).not.toContain("anon_");
  });
});
