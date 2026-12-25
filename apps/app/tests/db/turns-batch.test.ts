// recordTurns and addTurns write a whole batch of turns with one insert. The turns must read back in the order they
// were given, recordTurns must return the id of the last one (the answer the employee rates), and an empty batch writes
// nothing.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EMPTY_SEED } from "@/features/company/empty";
import { toSeedJson } from "@/features/company/parse";
import { getDb } from "@/lib/db/client";
import { recordTurns } from "@/lib/db/assist";
import { addTurns, createDraft } from "@/lib/db/ideas";
import { getDraft } from "@/server/read-models/idea-draft";

const db = getDb();
let companyId = "";
let userId = "";

beforeAll(async () => {
  await db.company.deleteMany({ where: { slug: "turns-batch" } });
  companyId = (await db.company.create({ data: { slug: "turns-batch", name: "Turns Batch", stage: "pilot", seedJson: toSeedJson(EMPTY_SEED) as object } })).id;
  userId = (await db.user.create({ data: { companyId, name: "Ann", email: "ann@turns-batch.test", role: "member" } })).id;
});

afterAll(async () => {
  await db.company.deleteMany({ where: { id: companyId } });
});

describe("recordTurns", () => {
  it("stores the turns in their order and returns the last one's id", async () => {
    const texts = ["q1", "a1", "q2", "a2", "q3", "a3"];
    const last = await recordTurns(companyId, texts.map((text, i) => ({ userId, sessionId: "s-batch", role: i % 2 ? "assistant" : "user", text })));
    const stored = await db.assistTurn.findMany({ where: { companyId, sessionId: "s-batch" }, orderBy: { createdAt: "asc" }, select: { id: true, text: true } });
    expect(stored.map((t) => t.text)).toEqual(texts);
    expect(last).toBe(stored.at(-1)?.id);
  });

  it("writes nothing for no turns", async () => {
    expect(await recordTurns(companyId, [])).toBeNull();
  });
});

describe("addTurns", () => {
  it("reads the turns back in the order they were given", async () => {
    const id = await createDraft(companyId, userId);
    const texts = ["idea", "which goal?", "cost", "how much?", "a lot", "noted"];
    const turns = texts.map((text, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", text }));
    expect(await addTurns(companyId, userId, id, turns, { title: "Idea", overall: 40, scores: [] })).toBe(true);
    expect(await addTurns(companyId, userId, id, [], { title: "Idea 2", overall: 41, scores: [] })).toBe(true);
    const draft = await getDraft(companyId, userId, id);
    expect(draft?.turns.map((t) => t.text)).toEqual(texts);
    expect(draft?.title).toBe("Idea 2");
  });
});
