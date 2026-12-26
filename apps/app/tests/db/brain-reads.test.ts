// A model call reads the part of the log it needs (server/brain.ts, server/ideas.ts raisedBefore and caseWithLog), and what reaches the
// model is what the whole log gives: the earlier cases of a published idea, one case's check-in and its planning run.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { aiGate } from "@/features/ai/gate";
import type { AiSettings } from "@/features/ai/settings";
import type { CaseEvent } from "@/features/cases/events";
import { reduce, type State } from "@/features/cases/reducer";
import { hasClosedAudience } from "@/features/cases/visibility";
import type { Seed } from "@/features/company/types";
import { roundSaid } from "@/features/projects/brain";
import { getDb } from "@/lib/db/client";
import { seedFor } from "@/server/company-seed";
import { generateMusterwerk } from "../../prisma/generators/musterwerk";
import { seedBulk } from "../e2e/db/fixtures/bulk-events";

const read = vi.hoisted(() => ({ events: 0 }));
vi.mock("@/lib/db/events", async (original) => {
  const real = await original<typeof import("@/lib/db/events")>();
  return {
    ...real,
    loadLogForSlug: async (...args: Parameters<typeof real.loadLogForSlug>) => { const log = await real.loadLogForSlug(...args); read.events += log?.events.length ?? 0; return log; },
    loadLogAround: async (...args: Parameters<typeof real.loadLogAround>) => { const log = await real.loadLogAround(...args); read.events += log.events.length; return log; },
  };
});

import { appendEventRow, loadLog } from "@/lib/db/events";
import { askBrain, askBrainCheckin, companyFor } from "@/server/brain";
import { companyOf } from "@/server/agent/brain";
import { raisedBefore } from "@/server/ideas";

const db = getDb();
const SLUG = "brain-reads";
const settings: AiSettings = { choice: "openai-compatible", region: "eu-central-1", model: "m", endpoint: "https://llm.example/v1", deployment: null };
const gate = aiGate({ stage: "demo", hasDatabase: true, dpaSignedAt: new Date("2026-10-01"), assistantOn: true, aiRouting: true, budget: null, settings, purpose: "routing" });
const policy = { patterns: [], ceiling: "internal" as const };
let companyId = "";
let seed: Seed;
let state: State;
let whole: CaseEvent[] = [];
let discussed = "";
let sent: Record<string, unknown>[] = [];
const fetchFake = (async (_url: unknown, init?: RequestInit) => {
  sent.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
  return new Response("{}", { status: 200 });
}) as typeof fetch;

const add = async (type: string, targetId: string, payload: object, actorUserId: string) => {
  const r = await appendEventRow(companyId, { id: crypto.randomUUID(), day: 0, type, actor: "x", targetId, payload } as never, { actorUserId });
  if (!r.ok) throw new Error(r.error);
};

beforeAll(async () => {
  vi.stubEnv("BRAIN_URL", "http://brain:8000");
  vi.stubEnv("BRAIN_API_KEY", "k");
  await db.company.deleteMany({});
  ({ companyId } = await generateMusterwerk(db, { slug: SLUG, people: 200, weeks: 6, seed: 7, now: new Date() }));
  // 400 more cases, two of five with a closed audience (so one page of raises is not enough) and raised in another order than their days.
  await seedBulk(companyId, { cases: 400, eventsPerCase: 4, now: new Date() });
  // What neither writes: a title above the ceiling, a merge, a new title and a discussion.
  const raises = await db.caseEvent.findMany({ where: { companyId, type: "case.raised" }, orderBy: [{ day: "desc" }, { seq: "asc" }], take: 40, select: { id: true, payload: true } });
  const plain = raises.find((r) => (r.payload as { visibility?: string }).visibility === undefined)!;
  await db.caseEvent.update({ where: { id: plain.id, companyId }, data: { payload: { ...(plain.payload as object), title: "Streng vertraulich: das neue Werk" } } });
  seed = await seedFor(SLUG);
  const [one, two] = await db.user.findMany({ where: { companyId, active: true }, orderBy: { id: "asc" }, take: 2 });
  const open = reduce(seed, await loadLog(companyId)).cases.filter((c) => c.status === "open" && !hasClosedAudience(c));
  await add("case.merged", open[0].id, { into: open[1].id }, one.id);
  await add("case.revised", open[1].id, { title: "Ein neuer Titel", body: "Ein neuer Text." }, one.id);
  discussed = open[2].id;
  await add("case.discussion", discussed, { missing: "Was kostet es?" }, one.id);
  await add("case.commented", discussed, { text: "Etwa 800 Euro." }, two.id);
  const log = await loadLog(companyId);
  whole = log.events;
  state = reduce(seed, log);
}, 300_000);

beforeEach(() => { sent = []; read.events = 0; });

afterAll(async () => {
  vi.unstubAllEnvs();
  await db.company.deleteMany({});
  await db.$disconnect();
});

const newest = () => [...state.cases].sort((a, b) => b.raisedDay - a.raisedDay);

it("the earlier cases come in the whole log's order and state, every one of them once", async () => {
  const pages = [];
  for await (const page of raisedBefore(SLUG, seed)) pages.push(page);
  expect(pages.length).toBeGreaterThan(1);
  expect(pages.flat()).toEqual(newest());
});

it("publishing an idea sends the model what the whole log gave it, from a part of the log", async () => {
  await askBrain(gate, SLUG, { title: "Gauge reads off", body: "The gauge reads off." }, policy, { key: "sk", fetch: fetchFake });
  const known = sent[0].known as { id: string; title: string; status: string }[];
  const readEvents = read.events;
  const co = await companyFor(SLUG, policy);
  const expected = newest().filter((c) => !hasClosedAudience(c)).flatMap((c) => {
    const title = co?.cleanAll([c.title]);
    return title ? [{ id: c.id, title: title[0], status: c.status }] : [];
  }).slice(0, 80);
  expect(expected).toHaveLength(80);
  expect(known).toEqual(expected);
  // Something was held back on each ground, so the comparison means something.
  expect(newest().slice(0, 80).some(hasClosedAudience)).toBe(true);
  expect(newest().slice(0, 40).some((c) => c.title.startsWith("Streng vertraulich") && !hasClosedAudience(c) && !known.some((k) => k.id === c.id))).toBe(true);
  expect(readEvents).toBeLessThan(whole.length * 0.7);
});

it("a check-in sends the one discussion as the whole log has it, and reads that case only", async () => {
  const c = state.cases.find((x) => x.id === discussed)!;
  await askBrainCheckin(gate, SLUG, c.id, [], policy, { key: "sk", fetch: fetchFake });
  expect(read.events).toBeLessThan(whole.length / 10);
  const co = await companyFor(SLUG, policy);
  const said = roundSaid(c, { events: whole, day: state.day }, (name) => seed.people.find((p) => p.name === name)?.role ?? null);
  const [title, body, missing, ...texts] = co!.cleanAll([c.title, c.body, c.discussion!.missing, ...said.map((s) => s.text)])!;
  expect(said.length).toBeGreaterThan(0);
  expect(sent[0]).toMatchObject({ idea: { title, body: body.trim() }, missing, said: said.map((s, i) => ({ who: s.who, text: texts[i] })), round: c.discussion!.round });
});

it("a planning run gets its case, a hint reads none of the log", async () => {
  const c = state.cases.find((x) => x.title === "Ein neuer Titel")!;
  expect((await companyOf(SLUG, policy, c.id))?.caseOf?.(c.id)).toEqual({ title: c.title, body: c.body });
  expect((await companyOf(SLUG, policy, "nope"))?.caseOf?.("nope")).toBeNull();
  read.events = 0;
  expect(await companyOf(SLUG, policy)).not.toBeNull();
  expect(read.events).toBe(0);
});
