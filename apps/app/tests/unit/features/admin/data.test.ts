// The Data page's pure part: the source cards (counts and verdicts) and what the AI may read.
import { describe, expect, it } from "vitest";
import { SEED } from "@/features/demo/seed";
import { DEMO_GOALS } from "@/features/demo/structure";
import { NO_KNOWLEDGE, rowsFromSeed } from "@/features/knowledge";
import { dataInventory, documentsByClass, latest, type InventoryFacts } from "@/features/admin/data";

let n = 0;
const knowledge = rowsFromSeed(SEED, DEMO_GOALS, () => "id" + ++n);

const facts: InventoryFacts = {
  people: 12,
  entra: true,
  knowledge,
  knowledgeFrom: "tables",
  updated: { org: new Date("2026-10-01"), routing: new Date("2026-10-02"), goals: new Date("2026-10-03") },
  documents: [
    { source: "erp", classification: "internal", count: 5, updatedAt: new Date("2026-10-10") },
    { source: "n8n", classification: "confidential", count: 3, updatedAt: new Date("2026-10-12") },
  ],
  ceiling: "internal",
  n8n: { events: 7, last: new Date("2026-10-15") },
};

const card = (f: InventoryFacts, id: string) => dataInventory(f).find((c) => c.id === id)!;

describe("dataInventory", () => {
  it("is one card per source, in the order a customer hands them over", () => {
    expect(dataInventory(facts).map((c) => c.id)).toEqual(["login", "org", "routing", "goals", "documents", "tools"]);
  });

  it("counts roles and units, never people's names", () => {
    const org = card(facts, "org");
    expect(org.size).toBe(`${knowledge.roles.filter((r) => r.title).length} roles · ${knowledge.units.length} units`);
    expect(JSON.stringify(dataInventory(facts))).not.toContain(knowledge.holders[0].name);
  });

  it("does not count a stand-in role (no title) as a role", () => {
    const k = { ...knowledge, roles: [...knowledge.roles, { ...knowledge.roles[0], id: "x", title: "" }] };
    expect(card({ ...facts, knowledge: k }, "org").size).toBe(card(facts, "org").size);
  });

  it("shows the date each table was last changed", () => {
    expect(card(facts, "routing").updatedAt).toEqual(new Date("2026-10-02"));
    expect(card(facts, "goals").updatedAt).toEqual(new Date("2026-10-03"));
  });

  it("warns when a table that routing needs is empty, and says what happens", () => {
    const empty = { ...facts, knowledge: NO_KNOWLEDGE, knowledgeFrom: "none" as const };
    expect(card(empty, "org")).toMatchObject({ tone: "warn", state: "empty" });
    expect(card(empty, "routing").note).toMatch(/no route/);
  });

  it("flags documents above the ceiling as stored but never searched", () => {
    const docs = card(facts, "documents");
    expect(docs).toMatchObject({ tone: "warn", size: "8 documents", origin: "erp, n8n", note: "3 above the ceiling: stored, never searched." });
    expect(docs.updatedAt).toEqual(new Date("2026-10-12"));
    // Raise the ceiling and the warning goes.
    expect(card({ ...facts, ceiling: "confidential" }, "documents")).toMatchObject({ tone: "ok", note: null });
  });

  it("is quiet, not red, for sources a company has not connected", () => {
    const none = { ...facts, documents: [], n8n: { events: 0, last: null } };
    expect(card(none, "documents")).toMatchObject({ tone: null, state: "none", size: "0 documents" });
    expect(card(none, "tools")).toMatchObject({ tone: null, state: "off" });
  });

  it("says where sign-in comes from", () => {
    expect(card(facts, "login").origin).toBe("Microsoft Entra + login codes");
    expect(card({ ...facts, entra: false }, "login")).toMatchObject({ origin: "login codes", note: "Microsoft sign-in is off for this company." });
  });

  it("uses the singular for one", () => {
    expect(card({ ...facts, people: 1 }, "login").size).toBe("1 person");
  });
});

describe("documentsByClass", () => {
  it("lists all four classes and marks what the AI may read", () => {
    const rows = documentsByClass(facts.documents, "internal");
    expect(rows.map((r) => [r.level, r.count, r.searched])).toEqual([
      ["public", 0, true],
      ["internal", 5, true],
      ["confidential", 3, false],
      ["strictly_confidential", 0, false],
    ]);
  });

  it("never lets strictly confidential through, whatever the ceiling", () => {
    expect(documentsByClass([], "confidential").find((r) => r.level === "strictly_confidential")!.searched).toBe(false);
  });
});

describe("latest", () => {
  it("is the newest date, and null for none", () => {
    expect(latest(new Date("2026-01-01"), null, new Date("2026-03-01"))).toEqual(new Date("2026-03-01"));
    expect(latest(null, undefined)).toBeNull();
  });
});
