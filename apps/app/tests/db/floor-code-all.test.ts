// Review of 18 Dec 2026, finding 2: the floor-code limits counted per device and per address only, so a guess spread
// over many addresses never ended. A company-wide budget of wrong codes (bucket floorCodeAll) now stops it; a right
// code is given back, and a wrong code and a deactivated member still look the same (D9).
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { toSeedJson } from "@/features/demo/parse";
import { SEED } from "@/features/demo/seed";
import { getDb } from "@/lib/db/client";
import { hashFloor, setFloorCode } from "@/lib/db/floor";

let address = "203.0.113.1";
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined }),
  headers: async () => new Headers({ "x-forwarded-for": address }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { floorSignInAction } from "@/server/actions/floor";
import { RULES } from "@/server/throttle";

const db = getDb();
const SLUG = "sec-floor-all";
const RIGHT = "424242";
const GONE = "131313";
let companyId = "";

beforeAll(async () => {
  process.env.AUTH_SECRET = "test-secret-test-secret-test-secret-0123456789";
  await db.company.deleteMany({ where: { slug: SLUG } });
  await db.rateCounter.deleteMany({});
  const c = await db.company.create({ data: { openedAt: new Date(), slug: SLUG, name: SLUG, seedJson: toSeedJson(SEED) as object } });
  companyId = c.id;
  const lena = await db.user.create({ data: { companyId, name: "Lena Lead", email: "lena@sec-floor.example", role: "leader" }, select: { id: true } });
  const gone = await db.user.create({ data: { companyId, name: "Gone Member", email: "gone@sec-floor.example", role: "member", active: false }, select: { id: true } });
  await setFloorCode(companyId, lena.id, hashFloor(companyId, RIGHT), null);
  await setFloorCode(companyId, gone.id, hashFloor(companyId, GONE), null);
});

afterAll(async () => {
  await db.company.deleteMany({ where: { slug: SLUG } });
  await db.rateCounter.deleteMany({});
  await db.$disconnect();
});

describe("floor codes: one budget of wrong codes per company", () => {
  it("right codes are given back: they do not use up the budget", async () => {
    for (let i = 0; i < RULES.floorCodeAll.limit + 5; i++) {
      address = `203.0.113.${(i % 200) + 1}`;
      expect(await floorSignInAction(SLUG, RIGHT)).toEqual({ ok: true, name: "Lena Lead" });
    }
  });

  it("a deactivated member's code looks like a wrong one (D9)", async () => {
    address = "198.18.0.1";
    expect(await floorSignInAction(SLUG, GONE)).toEqual({ ok: false, reason: "wrong" });
  });

  it("wrong codes spread over many addresses end in a lock for the company", async () => {
    // One guess per address: neither the device nor the address limit is ever reached.
    const answers: string[] = [];
    for (let i = 0; i < RULES.floorCodeAll.limit + 10; i++) {
      address = `198.18.${Math.floor(i / 250) + 1}.${(i % 250) + 1}`;
      const r = await floorSignInAction(SLUG, String(100000 + i));
      answers.push(r.ok ? "ok" : r.reason);
    }
    // the deactivated member's code above was the first wrong one
    expect(answers.filter((a) => a === "wrong")).toHaveLength(RULES.floorCodeAll.limit - 1);
    expect(answers.slice(-10).every((a) => a === "limited")).toBe(true);
  });

  it("while locked, even a right code from a fresh address gets no answer about it", async () => {
    address = "192.0.2.77";
    const r = await floorSignInAction(SLUG, RIGHT);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toBe("limited");
  });
});
