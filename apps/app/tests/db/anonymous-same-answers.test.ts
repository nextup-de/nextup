// The ids made per idea change nothing about who sees and may do what: for every kind of person and every choice of who sees an idea, the browser
// works out the same lists, the same desk and the same allowed actions from what it is sent as from the log with the real ids.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { meFor } from "@/features/auth/identity";
import type { Viewer } from "@/features/auth/session";
import type { EventLog, EventPayload } from "@/features/cases/events";
import { mayAppend } from "@/features/cases/permissions";
import { reduce } from "@/features/cases/reducer";
import { commentsOn, deskOf, mineOf } from "@/features/cases/selectors";
import { latestActivity } from "@/features/cases/feed";
import { missingRuleApprovals } from "@/features/cases/rule-steps";
import { canOpen } from "@/components/workspace/derive";
import type { Look } from "@/components/workspace/types";
import type { Seed } from "@/features/company/types";
import { getDb } from "@/lib/db/client";
import { companySeed } from "@/lib/db/companies";
import { loadLogFor, membersOfViewer, seedForViewer } from "@/lib/db/viewer-log";
import { shellDataFor } from "@/server/shell-data";
import { makeCompany, NAME, OTHERS, raise, viewerOf, type Company, type Who } from "./anonymous-company";

let viewer: Viewer | null = null;
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }) }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/features/auth/session", () => ({ getViewerFor: vi.fn(async (slug: string) => (viewer && viewer.companySlug === slug ? viewer : null)) }));

const { appendEventAction } = await import("@/server/actions/events");
type Type = Parameters<typeof appendEventAction>[0]["type"];
const db = getDb();
let co: Company;

async function send(who: Who, type: Type, target: string, payload: EventPayload = {}) {
  viewer = viewerOf(co, who);
  expect(await appendEventAction({ slug: co.slug, id: crypto.randomUUID(), type, target, payload }), `${type} on ${target} by ${who}`).toEqual({ ok: true });
}
const company = async () => companySeed(await db.company.findUniqueOrThrow({ where: { id: co.id }, select: { id: true, seedJson: true, stage: true } }));

/** What the layout sent before: the viewer's log and seed with the real ids. */
async function before(who: Who): Promise<{ log: EventLog; seed: Seed }> {
  const v = viewerOf(co, who), full = await company();
  const [got, members] = await Promise.all([loadLogFor(co.id, v, new Date(), full), membersOfViewer(co.id, v.userId)]);
  return { log: got.log, seed: { ...seedForViewer(full, got.caseIds!, got.projectIds!), ...(members.length ? { members } : {}) } };
}

const ASKS: { type: Type; payload: EventPayload }[] = [
  { type: "case.commented", payload: { text: "Hello" } }, { type: "case.affected", payload: { why: "Me too" } }, { type: "case.followed", payload: {} },
  { type: "case.read", payload: {} }, { type: "case.asked", payload: { text: "Which line?" } }, { type: "case.answered", payload: { text: "Line 3" } },
  { type: "case.revised", payload: { body: "Version 2" } }, { type: "case.withdrawn", payload: {} }, { type: "case.costed", payload: { eur: 100, basis: "Quote" } },
  { type: "case.decided", payload: { answer: "yes" } }, { type: "case.decided", payload: { answer: "no", reason: "There is no budget for it this year.", changeIf: "Next year" } },
  { type: "case.step.added", payload: { stepKind: "check", title: "Which line?", toUserId: "u", to: "X" } },
  { type: "case.step.added", payload: { stepKind: "ask", title: "Which line?", toUserId: "u", to: "X" } },
  { type: "case.reopened", payload: { why: "resent" } }, { type: "case.discussion", payload: { invited: ["X"], invitedUserIds: ["u"], missing: "Numbers" } },
];
const PROJECT_ASKS: { type: Type; payload: EventPayload }[] = [
  { type: "project.commented", payload: { text: "Hi" } }, { type: "project.step.added", payload: { stepId: "n", text: "New" } }, { type: "project.claimed", payload: {} },
  { type: "project.step.moved", payload: { stepId: "s1", to: "done" } }, { type: "project.member", payload: { name: "X", userId: "u", on: true } },
  { type: "project.renamed", payload: { title: "Another name" } }, { type: "project.stopped", payload: { why: "No longer needed" } },
];

/** What the screens work out from a log and a seed, without an id of anybody else in it. */
function screens(who: Who, { log, seed }: { log: EventLog; seed: Seed }) {
  const v = viewerOf(co, who), S = reduce(seed, log), me = meFor(v.userId, S.seats);
  const look = { me, role: v.role, seed, S, log } as unknown as Look;
  const actor = { role: v.role, name: v.name, handle: v.handle, userId: v.userId, me };
  const may = (target: string, asks: typeof ASKS) => asks.map((a) => [a.type, mayAppend(actor, { ...a, target }, S).ok]);
  return {
    ideas: S.cases.filter((c) => canOpen(look, c)).map((c) => [c.id, c.from, c.status, commentsOn(log, c.id).length, latestActivity(c.id, log, S.seats)?.kind]),
    hidden: S.cases.filter((c) => !canOpen(look, c)).map((c) => c.id),
    mine: mineOf(S, me).map((c) => c.id), desk: deskOf(S, me).map((c) => c.id),
    owed: S.cases.map((c) => [c.id, missingRuleApprovals(c, S)]),
    may: S.cases.map((c) => [c.id, may(c.id, ASKS)]),
    projects: S.projects.map((p) => [p.id, p.lead, p.authors, p.memberUserIds, p.authorUserIds.length, p.steps.map((s) => [s.text, s.ownerUserId]), may(p.id, PROJECT_ASKS)]),
  };
}

const IDEAS: [id: string, by: Who, choice: EventPayload][] = [
  ["none", "jonas", {}], ["everyone", "jonas", { visibility: "everyone" }], ["private", "jonas", { visibility: "private" }],
  ["picked", "jonas", { visibility: "custom" }], ["named-none", "jonas", { asName: true }], ["named-private", "jonas", { asName: true, visibility: "private" }],
  ["kim-none", "kim", {}], ["kim-everyone", "kim", { visibility: "everyone" }], ["kim-private", "kim", { visibility: "private" }],
];

beforeAll(async () => {
  process.env.AUTH_SECRET ??= "anonymous-ids-secret-0123456789abcdef";
  co = await makeCompany("anon-same");
  // Kim has no seat: whoever is her manager in the directory is her line.
  await db.user.updateMany({ where: { companyId: co.id, id: co.user.kim }, data: { managerId: co.user.dana } });
  for (const [id, by, choice] of IDEAS) await send(by, "case.raised", id, raise(id, id === "picked" ? { ...choice, seenByUserIds: [co.user.kim] } : choice));
  await send("jonas", "case.commented", "kim-everyone", { text: "Same on my line" });
  await send("lars", "case.asked", "none", { text: "Which line?" });
  await send("jonas", "case.answered", "none", { text: "Line 3" });
  await send("lars", "case.step.added", "none", { stepKind: "check", title: "Is it safe?", toUserId: co.user.kim, to: "Kim Weber" });
  await send("lars", "case.decided", "everyone", { answer: "yes", projectId: "p-one", lead: "Lars Sander", leadUserId: co.user.lars, title: "One" });
  await send("lars", "project.member", "p-one", { name: NAME, userId: co.user.jonas, on: true });
  await send("jonas", "project.step.added", "p-one", { stepId: "s1", text: "Measure it", owner: NAME, ownerUserId: co.user.jonas });
}, 60_000);

afterAll(async () => {
  await db.company.deleteMany({ where: { slug: "anon-same" } });
  await db.$disconnect();
});

describe.each(["jonas", ...OTHERS] as const)("%s", (who) => {
  it("sees and may do the same with the ids made per idea as with the real ones", async () => {
    const was = await before(who);
    const now = await shellDataFor(viewerOf(co, who), await company());
    const [a, b] = [screens(who, was), screens(who, { log: now.log!, seed: now.seed })];
    expect(b).toEqual(a);
    expect(a.ideas.length).toBeGreaterThan(1);
    // The server sends only what the viewer may open, so nothing in it may drop out of the lists.
    expect(b.hidden).toEqual([]);
  });
});

it("tells the raiser's line, and nobody else, that they may open an idea without a choice", async () => {
  const lines = await Promise.all(OTHERS.map(async (who) => [who, (await shellDataFor(viewerOf(co, who), await company())).seed.viewerFacts?.lineCases]));
  expect(Object.fromEntries(lines)).toEqual({ kim: [], dana: ["none", "kim-none"], lars: [], mira: [] });
});
