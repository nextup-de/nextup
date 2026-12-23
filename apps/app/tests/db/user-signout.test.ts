// Signing out ends the session on the server: a copy of the cookie opens nothing, the person's other devices stay signed in.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { SESSION_COOKIE, SESSION_TTL_SECONDS } from "@/features/auth/cookie";
import { getDb } from "@/lib/db/client";
import { loadAdminRevokedAt, saveAdminRevokedAt } from "@/lib/db/admin-revocation";

const SECRET = "user-signout-test-secret-0123456789abc";
let cookie: string | undefined;
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (n: string) => (n === SESSION_COOKIE && cookie ? { value: cookie } : undefined),
    set: (n: string, v: string) => { if (n === SESSION_COOKIE) cookie = v; },
    delete: () => { cookie = undefined; },
  }),
}));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error("REDIRECT " + to); } }));

const { signOut } = await import("@/server/actions/auth");
const { issueSession } = await import("@/server/issue-session");
const { getViewerFor } = await import("@/features/auth/session");

const db = getDb();
const SLUG = "signout-users";
const rows = () => db.adminRevocation.findMany({ where: { id: { startsWith: "session:" } } });
let companyId = "";
let ada = { id: "", name: "Ada", handle: null, role: "member" };

/** A sign-in on a device, `ago` seconds back: two in the same second would be the same cookie. */
async function device(ago: number): Promise<string> {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() - ago * 1000 });
  await issueSession(companyId, SLUG, ada);
  vi.useRealTimers();
  return cookie!;
}
const open = async (c: string) => { cookie = c; return (await getViewerFor(SLUG)) !== null; };
const leave = async (c: string | undefined) => { cookie = c; await expect(signOut(SLUG)).rejects.toThrow(/^REDIRECT .*login$/); };

beforeAll(() => { vi.stubEnv("AUTH_SECRET", SECRET); });
beforeEach(async () => {
  vi.restoreAllMocks();
  await db.$executeRaw`DELETE FROM "AdminRevocation"`;
  await db.company.deleteMany({});
  companyId = (await db.company.create({ data: { slug: SLUG, name: "Signout", stage: "pilot", seedJson: {} } })).id;
  ada = { ...ada, id: (await db.user.create({ data: { companyId, name: "Ada", email: "ada@signout.example", role: "member" } })).id };
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await db.$executeRaw`DELETE FROM "AdminRevocation"`;
  await db.company.deleteMany({});
  await db.$disconnect();
});

it("ends a copied cookie, and leaves the person's other device signed in", async () => {
  const [laptop, phone] = [await device(60), await device(30)];
  expect(await open(laptop)).toBe(true);
  await leave(laptop);
  expect(cookie).toBeUndefined();
  expect(await open(laptop)).toBe(false);
  expect(await open(phone)).toBe(true);
});

it("ends the copy also when its signature is written another way", async () => {
  const laptop = await device(60);
  await leave(laptop);
  expect(await open(laptop + "=")).toBe(false);
});

it("lets the same person sign in again", async () => {
  await leave(await device(60));
  expect(await open(await device(0))).toBe(true);
});

it("writes nothing for no cookie, a forged one or one that expired", async () => {
  const laptop = await device(60);
  for (const c of [undefined, "a.b", laptop.slice(0, -4) + "AAAA", await device(SESSION_TTL_SECONDS + 5)]) await leave(c);
  expect(await rows()).toEqual([]);
});

it("drops rows whose cookie has expired, keeps the others and /admin's own row", async () => {
  await saveAdminRevokedAt(1000);
  const old = new Date(Date.now() - (SESSION_TTL_SECONDS + 60) * 1000);
  await db.adminRevocation.create({ data: { id: "session:old", revokedAt: old } });
  await db.adminRevocation.create({ data: { id: "session:recent", revokedAt: new Date() } });
  await leave(await device(60));
  expect((await rows()).map((r) => r.id)).not.toContain("session:old");
  expect(await rows()).toHaveLength(2);
  expect(await loadAdminRevokedAt()).toBe(1000);
});

it("still signs this browser out when the database does not take the write", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(db.adminRevocation, "upsert").mockRejectedValue(new Error("down"));
  await leave(await device(60));
  expect(cookie).toBeUndefined();
});

it("opens nothing while the database cannot say", async () => {
  const laptop = await device(60);
  vi.spyOn(db.adminRevocation, "findUnique").mockRejectedValue(new Error("down"));
  expect(await open(laptop)).toBe(false);
});
