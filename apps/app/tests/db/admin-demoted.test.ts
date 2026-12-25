// A stack admin's personal sign-in to /admin holds while they are an active stack admin, not for the cookie's 8 hours.
import { afterAll, beforeAll, beforeEach, afterEach, expect, it, vi } from "vitest";
import { ADMIN_COOKIE, signAdmin } from "@/features/auth/cookie";
import { getDb } from "@/lib/db/client";

const SECRET = "admin-demoted-test-secret-0123456789";
let cookie: string | undefined;
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: (n: string) => (n === ADMIN_COOKIE && cookie ? { value: cookie } : undefined), set: () => {}, delete: () => {} }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirect"); }, notFound: () => { throw new Error("notFound"); } }));

const { isAdmin } = await import("@/server/admin-auth");
const { setStackAdminAction } = await import("@/server/actions/admin");

const db = getDb();
const SLUG = "demoted-co";
let companyId = "";
let otherCompany = "";
let kim = "";
let lea = "";
const signed = (uid?: string, by = "Kim") => signAdmin(Math.floor(Date.now() / 1000) + 3600, SECRET, by, false, "stack-admin", uid);
const admin = (company: string, name: string) => db.user.create({ data: { companyId: company, name, email: `${name.toLowerCase()}@${company}.example`, role: "manager", isStackAdmin: true } });

beforeAll(async () => {
  vi.stubEnv("AUTH_SECRET", SECRET);
  vi.stubEnv("TENANT_MODE", "single");
  vi.stubEnv("COMPANY_SLUG", SLUG);
  await db.$executeRaw`DELETE FROM "AdminRevocation"`;
});

beforeEach(async () => {
  await db.company.deleteMany({});
  companyId = (await db.company.create({ data: { slug: SLUG, name: "Demoted", stage: "pilot", seedJson: {} } })).id;
  otherCompany = (await db.company.create({ data: { slug: "other-co", name: "Other", stage: "pilot", seedJson: {} } })).id;
  kim = (await admin(companyId, "Kim")).id;
  lea = (await admin(companyId, "Lea")).id;
  cookie = signed(kim);
});

afterEach(() => vi.restoreAllMocks());

afterAll(async () => {
  vi.unstubAllEnvs();
  await db.company.deleteMany({});
  await db.$disconnect();
});

it("stays open while the person is an active stack admin", async () => {
  expect(await isAdmin()).toBe(true);
  expect(await isAdmin()).toBe(true);
});

it("ends when another admin takes the flag away, for them only, and comes back with the flag", async () => {
  cookie = signed(lea, "Lea");
  const form = new FormData();
  form.set("slug", SLUG);
  form.append("userId", kim);
  expect(await setStackAdminAction({}, form)).toEqual({ saved: true });
  expect(await isAdmin()).toBe(true);
  cookie = signed(kim);
  expect(await isAdmin()).toBe(false);
  await db.user.update({ where: { id: kim, companyId }, data: { isStackAdmin: true } });
  expect(await isAdmin()).toBe(true);
});

it("ends when the person is deactivated or deleted", async () => {
  await db.user.update({ where: { id: kim, companyId }, data: { active: false } });
  expect(await isAdmin()).toBe(false);
  await db.user.delete({ where: { id: kim, companyId } });
  expect(await isAdmin()).toBe(false);
});

it("does not count a stack admin of another company, nor a cookie that names nobody", async () => {
  cookie = signed((await admin(otherCompany, "Kim")).id);
  expect(await isAdmin()).toBe(false);
  cookie = signed();
  expect(await isAdmin()).toBe(false);
});

it("is closed while the database cannot say", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(db.user, "count").mockRejectedValue(new Error("down"));
  expect(await isAdmin()).toBe(false);
});
