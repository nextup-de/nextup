// Two ways a private idea could show although its raiser closed it: its row in the visibility table is missing, and a
// project it joined after an open idea had opened that project.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { toSeedJson } from "@/features/company/parse";
import { SEED } from "@/features/demo/seed";
import { getDb } from "@/lib/db/client";
import { appendEventRow } from "@/lib/db/events";
import { mayOpen } from "@/lib/db/viewer-log";
import { getProject, listProjects } from "@/server/api/read";

const db = getDb();
const SLUG = "unprojected-co";
const ids = { company: "", raiser: "", other: "" };

let n = 0;
async function send(type: string, target: string, payload: object, actorUserId: string) {
  const r = await appendEventRow(ids.company, { id: `u${++n}`, day: 0, type, actor: "Ann", targetId: target, payload } as never, { actorUserId });
  if (!r.ok) throw new Error(r.error);
}
const as = (userId: string) => ({ userId, role: "member" as const });

beforeAll(async () => {
  await db.company.deleteMany({});
  const seedJson = toSeedJson({ ...SEED, cases: [], projects: [], ideas: [] }) as object;
  ids.company = (await db.company.create({ data: { slug: SLUG, name: "Unprojected", stage: "pilot", seedJson } })).id;
  const user = async (name: string) => (await db.user.create({ data: { companyId: ids.company, name, email: `${name}@unprojected.example`, role: "member" } })).id;
  ids.raiser = await user("Ann");
  ids.other = await user("Bo");
  await send("case.raised", "c-open", { title: "Open", visibility: "everyone" }, ids.raiser);
  await send("case.raised", "c-private", { title: "Private", visibility: "private" }, ids.raiser);
  await send("case.raised", "c-alone", { title: "Alone" }, ids.raiser);
});
afterAll(async () => {
  await db.company.deleteMany({});
  await db.$disconnect();
});

describe("a case without a row in the visibility table", () => {
  it("is judged by the rule itself: a private one stays closed, an open one opens", async () => {
    await db.caseView.deleteMany({ where: { companyId: ids.company, caseId: { in: ["c-open", "c-private"] } } });
    expect(await mayOpen(ids.company, as(ids.other), "c-private")).toBe(false);
    expect(await mayOpen(ids.company, as(ids.raiser), "c-private")).toBe(true);
    expect(await mayOpen(ids.company, as(ids.other), "c-open")).toBe(true);
  });

  it("is null only when there is no such case", async () => {
    expect(await mayOpen(ids.company, as(ids.other), "c-nobody")).toBeNull();
  });
});

describe("API v1 and a project with several ideas", () => {
  it("hides the project once a private idea joined it, whichever idea came first", async () => {
    const yes = { lead: "Lee", answer: "yes", reason: "Go" };
    await send("case.decided", "c-alone", { ...yes, projectId: "p-alone" }, ids.raiser);
    await send("case.decided", "c-open", { ...yes, projectId: "p-shared" }, ids.raiser);
    expect(await getProject(SLUG, ids.company, "p-shared")).not.toBeNull();
    await send("case.decided", "c-private", { ...yes, projectId: "p-shared" }, ids.raiser);
    expect(await getProject(SLUG, ids.company, "p-shared")).toBeNull();
    expect((await listProjects(SLUG, ids.company, { limit: 50 }))?.data.map((p) => p.id)).toEqual(["p-alone"]);
  });
});
