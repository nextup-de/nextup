// An open tab loads its page again only when the mark or the page stamp is another one (components/workspace/pollForChanges.ts). So everything the
// layout sends beside the log must be in one of the two: here it changes one thing at a time and the answer of /changes?all must be another one,
// while one's own quiet company, another company's change and a second look leave it as it is.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/features/auth/session";
import { getDb } from "@/lib/db/client";
import { appendEventRow } from "@/lib/db/events";
import { rebuildProjections } from "@/lib/db/projections/case-view";
import { invalidateFlags } from "@/server/flags";
import { makeCompany, raise, viewerOf, type Company, type Who } from "./anonymous-company";

const session = vi.hoisted(() => ({ viewer: null as null | Viewer, cookie: undefined as string | undefined }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => (session.cookie ? { value: session.cookie } : undefined), set: () => {}, delete: () => {} }) }));
vi.mock("@/features/auth/session", () => ({
  getViewer: async () => session.viewer,
  getViewerFor: async (slug: string) => (session.viewer?.companySlug === slug ? session.viewer : null),
}));
import { GET } from "@/app/api/[company]/changes/route";

const db = getDb();
const SLUG = "page-stamp", OTHER = "page-stamp-other";
let co: Company, other: Company;

const answer = async (who: Who, query = "?all"): Promise<string> => {
  session.viewer = viewerOf(co, who);
  const r = await GET(new Request(`http://x/api/${SLUG}/changes${query}`), { params: Promise.resolve({ company: SLUG }) });
  expect(r.status).toBe(200);
  return r.text();
};

beforeAll(async () => {
  process.env.AUTH_SECRET ??= "page-stamp-secret-0123456789abcdef";
  co = await makeCompany(SLUG);
  other = await makeCompany(OTHER);
  await appendEventRow(co.id, { id: "ps-1", day: 0, type: "case.raised", actor: "Kim Weber", targetId: "ps-c", payload: raise("One", { visibility: "everyone" }) }, { actorUserId: co.user.kim });
  await rebuildProjections(co.id);
}, 60_000);
beforeEach(() => { session.cookie = undefined; vi.unstubAllEnvs(); invalidateFlags(); });
afterAll(async () => {
  await db.company.deleteMany({ where: { slug: { in: [SLUG, OTHER] } } });
  await db.$disconnect();
});

describe("GET /changes", () => {
  it("answers the mark alone, and with ?all the page stamp after it", async () => {
    const [short, long] = [await answer("lars", ""), await answer("lars")];
    expect(short).not.toContain(" ");
    expect(long.split(" ")).toEqual([short, expect.stringMatching(/^[\w-]{43}$/)]);
  });

  it("answers the same while nothing changed, whatever happens in another company", async () => {
    const before = await answer("lars");
    await db.user.updateMany({ where: { id: other.user.kim, companyId: other.id }, data: { active: false } });
    await db.companyConfig.upsert({ where: { companyId: other.id }, create: { companyId: other.id, defaultLocale: "de" }, update: { defaultLocale: "de" } });
    expect(await answer("lars")).toBe(before);
  });

  const user = (who: Who, data: Parameters<typeof db.user.updateMany>[0]["data"]) => db.user.updateMany({ where: { id: co.user[who], companyId: co.id }, data });
  const changes: [string, () => Promise<unknown>][] = [
    ["an event on an idea they may open", () => appendEventRow(co.id, { id: "ps-2", day: 0, type: "case.read", actor: "Lars Sander", targetId: "ps-c", payload: {} }, { actorUserId: co.user.lars })],
    ["the name of the company", () => db.company.update({ where: { id: co.id }, data: { name: "Renamed" } })],
    ["a routing rule", () => db.routingRule.updateMany({ where: { companyId: co.id }, data: { type: "Quality and safety" } })],
    ["a switch", async () => { await db.featureFlag.updateMany({ where: { companyId: co.id, key: "discussion" }, data: { enabled: false } }); invalidateFlags(SLUG); }],
    ["their own seat", () => db.orgRoleHolder.updateMany({ where: { id: co.seat.lars, companyId: co.id }, data: { userId: co.user.kim } })],
    ["a role's title", () => db.orgRole.updateMany({ where: { companyId: co.id, title: "Shift lead" }, data: { title: "Shift manager" } })],
    ["their own name and department", () => user("lars", { name: "Lars Neu", dept: "Quality" })],
    ["somebody without a page of their own leaving", () => user("kim", { active: false })],
    ["the language of the company", () => db.companyConfig.upsert({ where: { companyId: co.id }, create: { companyId: co.id, defaultLocale: "de" }, update: { defaultLocale: "de" } })],
    ["their own language", () => user("lars", { locale: "en" })],
    ["the language this browser picked", async () => { session.cookie = "de"; }],
    ["the day", async () => { vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 14 * 86_400_000 }); }],
  ];
  it.each(changes)("answers something else after a change of %s", async (_, change) => {
    const before = await answer("lars");
    await change();
    try {
      expect(await answer("lars")).not.toBe(before);
    } finally {
      vi.useRealTimers();
    }
  });

  it("answers something else to a person whose role changed", async () => {
    const before = await answer("lars");
    session.viewer = { ...viewerOf(co, "lars"), role: "manager" };
    const r = await GET(new Request(`http://x/api/${SLUG}/changes?all`), { params: Promise.resolve({ company: SLUG }) });
    expect(await r.text()).not.toBe(before);
  });

  it("answers something else once the menu leads to the console, in a company's own stack", async () => {
    vi.stubEnv("TENANT_MODE", "single");
    vi.stubEnv("COMPANY_SLUG", SLUG);
    const before = await answer("lars");
    await user("lars", { isStackAdmin: true });
    expect(await answer("lars")).not.toBe(before);
  });
});
