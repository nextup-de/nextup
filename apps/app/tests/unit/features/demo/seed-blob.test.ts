// The seed survives a round trip through Postgres JSON.
//
// This is the load-bearing test for the whole "keep the Seed as a blob" decision: if a company's
// seedJson does not reduce to the same thing the built-in seed does, every page renders wrong.
// It asserts behaviour (what reduce() produces), not deep equality - JSON.stringify drops keys
// whose value is undefined, so `{ blocker: undefined }` and `{}` are the same seed but not the
// same object.
import { describe, expect, it } from "vitest";
import { SEED } from "@/features/demo/seed";
import { isSeed, parseSeed, SeedShapeError, toSeedJson } from "@/features/company/parse";
import { emptyLog } from "@/features/cases/events";
import { reduce } from "@/features/cases/reducer";

const roundTrip = () => parseSeed(JSON.parse(JSON.stringify(toSeedJson(SEED))));

describe("parseSeed", () => {
  it("accepts the built-in seed after a JSON round trip", () => {
    expect(() => roundTrip()).not.toThrow();
  });

  it("keeps every collection the pages read", () => {
    const seed = roundTrip();
    expect(seed.depts.length).toBe(SEED.depts.length);
    expect(seed.people.length).toBe(SEED.people.length);
    expect(seed.routes.length).toBe(SEED.routes.length);
    expect(seed.cases.length).toBe(SEED.cases.length);
    expect(seed.ideas.length).toBe(SEED.ideas.length);
    expect(seed.problems.length).toBe(SEED.problems.length);
    expect(seed.personas.length).toBe(SEED.personas.length);
    expect(seed.promiseDays).toBe(SEED.promiseDays);
  });

  it("reduces to exactly what the built-in seed reduces to", () => {
    // The real contract. Same cases, same desks, same ledger.
    const fromBlob = reduce(roundTrip(), emptyLog());
    const fromSeed = reduce(SEED, emptyLog());

    expect(fromBlob.cases.length).toBe(fromSeed.cases.length);
    expect(fromBlob.cases.map((c) => c.id)).toEqual(fromSeed.cases.map((c) => c.id));
    expect(fromBlob.cases.map((c) => c.assignee)).toEqual(fromSeed.cases.map((c) => c.assignee));
    expect(fromBlob.cases.map((c) => c.open)).toEqual(fromSeed.cases.map((c) => c.open));
    expect(fromBlob.ledger).toEqual(fromSeed.ledger);
    expect(fromBlob.ideas.map((i) => i.status)).toEqual(fromSeed.ideas.map((i) => i.status));
    expect(fromBlob.problems.map((p) => p.id)).toEqual(fromSeed.problems.map((p) => p.id));
  });

  it("preserves seed history, which lives in the blob rather than in the event table", () => {
    // reducer.ts synthesises seed events from SeedCase.seedEvents. If the round trip lost them,
    // shipped and building cases would come back as freshly raised.
    const fromBlob = reduce(roundTrip(), emptyLog());
    const fromSeed = reduce(SEED, emptyLog());
    expect(fromBlob.cases.map((c) => c.history.length)).toEqual(
      fromSeed.cases.map((c) => c.history.length),
    );
  });

  it("rejects a blob that is not a seed", () => {
    expect(() => parseSeed(null)).toThrow(SeedShapeError);
    expect(() => parseSeed({})).toThrow(SeedShapeError);
    expect(() => parseSeed([])).toThrow(SeedShapeError);
    expect(() => parseSeed("{}")).toThrow(SeedShapeError);
    expect(() => parseSeed({ ...toSeedJson(SEED) as object, routes: undefined })).toThrow(SeedShapeError);
    expect(() => parseSeed({ ...toSeedJson(SEED) as object, promiseDays: "5" })).toThrow(SeedShapeError);
  });

  // What a company stored before 29 Dec 2026 also carries (a page that is gone read it).
  const OLD = {
    waitingOn: [{ title: "MES logins", owner: "L. Brandt", dept: "HR / IT", age: 1, promised: 5 }],
    stall: [{ reason: "Not responsible", days: 17, share: 0.28, note: "nobody owns it" }],
    ledger: { firstAnswer: "26 h", escalated: 9 }, metrics: { signals: 131 }, views: { inbox: { title: "Inbox", sub: "" } },
  };

  it("loads a seed stored with the fields nothing reads any more, and leaves them behind", () => {
    const seed = parseSeed({ ...(toSeedJson(SEED) as object), ...OLD });
    expect(Object.keys(seed).filter((key) => key in OLD)).toEqual([]);
    expect(reduce(seed, emptyLog())).toEqual(reduce(roundTrip(), emptyLog()));
  });

  it("stores those fields empty, so the release before can still read it", () => {
    expect(toSeedJson(SEED)).toMatchObject({ waitingOn: [], stall: [], ledger: {}, metrics: {}, views: {} });
  });

  it("names the offending key so a bad company is findable", () => {
    expect(() => parseSeed({ ...(toSeedJson(SEED) as object), cases: undefined })).toThrow(/cases/);
  });

  it("isSeed answers without throwing", () => {
    expect(isSeed(toSeedJson(SEED))).toBe(true);
    expect(isSeed({})).toBe(false);
  });
});
