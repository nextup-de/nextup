// A mail's language comes from its recipient, found by email (i18n/server.ts localeForEmail). The lookup is exact,
// ignoring case: Prisma's `mode: "insensitive"` is ILIKE on Postgres, so an unescaped a_b@x.ch would also find
// axb@x.ch and mail them in that person's language.
import { beforeEach, expect, it, vi } from "vitest";

const findFirst = vi.fn();
const findUnique = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/features/auth/session", () => ({ getViewer: async () => null }));
vi.mock("@/lib/db/mode", () => ({ hasDatabase: () => true }));
vi.mock("@/lib/db/client", () => ({ getDb: () => ({ user: { findFirst }, companyConfig: { findUnique } }) }));

const { localeForEmail } = await import("@/i18n/server");

beforeEach(() => {
  findFirst.mockReset().mockResolvedValue({ locale: "de" });
  findUnique.mockReset().mockResolvedValue({ defaultLocale: "en" });
});

it("looks the recipient up by the exact address: _ and % are letters, not wildcards", async () => {
  expect(await localeForEmail("co1", " a_b%c@x.ch ")).toBe("de");
  expect(findFirst).toHaveBeenCalledWith({
    where: { companyId: "co1", email: { equals: "a\\_b\\%c@x.ch", mode: "insensitive" } },
    select: { locale: true },
  });
});

it("still ignores case", async () => {
  await localeForEmail("co1", "Mia@X.ch");
  expect(findFirst.mock.calls[0][0].where.email).toEqual({ equals: "Mia@X.ch", mode: "insensitive" });
});
