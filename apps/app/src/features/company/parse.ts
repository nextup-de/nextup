// Read a `Seed` back out of JSON (Company.seedJson) and fail loudly if it is not one.
//
// Pure: no database, no Next. features/demo/seed.ts stays exactly as it is - the built-in acme seed and the
// template new companies are cloned from - because tests/unit/{cases,rows,evaluate}.test.ts
// import its named exports.
//
// Why this is a shape check and not a field-by-field schema: the blob is written by our own admin
// action from a `Seed` that already typechecked, never by a user. What we actually need to catch
// is "this company's JSON is empty / truncated / from an older shape", which shows up as a
// missing or wrong-typed top-level key. A full nested validation would be a second copy of
// types.ts to keep in sync.
import { DEMO_CLOCK } from "@/features/clock";
import type { Seed } from "./types";

/** The arrays every Seed carries. A company missing one of these would render a broken page. */
const ARRAY_KEYS = [
  "depts",
  "people",
  "problems",
  "ideas",
  "initiatives",
  "outcomes",
  "personas",
  "leaders",
  "routes",
  "cases",
  "buddies",
] as const;

const NUMBER_KEYS = ["promiseDays", "outcomeDays"] as const;

/**
 * What every seed stored before 29 Dec 2026 also carries and nothing reads: titles and made-up figures of a page that is gone.
 * Left behind on reading. Written on as empty, because the release before this one refuses a seed without them: a rollback must
 * still open every company. To be dropped from toSeedJson() once no such release can come back.
 */
const NO_LONGER_READ = { waitingOn: [], stall: [], ledger: {}, metrics: {}, views: {} };

export class SeedShapeError extends Error {
  constructor(what: string) {
    super(`Company seed JSON is not a Seed: ${what}`);
    this.name = "SeedShapeError";
  }
}

/** Throws SeedShapeError rather than returning a half-valid Seed - a broken blob is a bug. */
export function parseSeed(value: unknown): Seed {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new SeedShapeError(`expected an object, got ${Array.isArray(value) ? "an array" : typeof value}`);
  }
  const v = value as Record<string, unknown>;

  for (const key of NUMBER_KEYS) {
    if (typeof v[key] !== "number") throw new SeedShapeError(`${key} is not a number`);
  }
  for (const key of ARRAY_KEYS) {
    if (!Array.isArray(v[key])) throw new SeedShapeError(`${key} is not an array`);
  }

  // Shape verified; the nested rows came from a Seed that already typechecked when it was written.
  // A stored `seats` is ignored too. Old blobs have neither goals nor spend (both come from the tables).
  const read = Object.fromEntries(Object.entries(v).filter(([key]) => !(key in NO_LONGER_READ))) as Seed;
  return { ...read, seats: [], goals: Array.isArray(v.goals) ? (v.goals as Seed["goals"]) : [], spend: (v.spend as Seed["spend"] | undefined) ?? null, clock: DEMO_CLOCK };
}

/** True when `value` is a usable Seed. For callers that want to fall back rather than throw. */
export function isSeed(value: unknown): value is Seed {
  try {
    parseSeed(value);
    return true;
  } catch {
    return false;
  }
}

/** A Seed as it goes into Postgres. JSON.stringify drops undefined optionals, which is fine - the
 *  reducer treats a missing optional and an undefined one identically. */
export function toSeedJson(seed: Seed): unknown {
  return JSON.parse(JSON.stringify({ ...seed, ...NO_LONGER_READ }));
}

/** What a company stores of a seed: the seed with its structure, goals and spend rule removed; those live in the tables. */
export function contentOnly(seed: Seed): Seed {
  return { ...seed, depts: [], people: [], routes: [], seats: [], goals: [], spend: null, clock: DEMO_CLOCK };
}
