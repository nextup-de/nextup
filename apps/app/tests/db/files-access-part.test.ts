// The file check reads only what hangs together with the one idea or project it is asked about (lib/db/viewer-log.ts loadLogOn). Here every check is
// asked twice, that way and with the viewer's whole log as before, for people of every kind on ideas and projects of every kind: the answer, and
// which refusal it is, must be the same one. What some of them must answer is written out too, so two equal mistakes do not pass.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/features/auth/session";
import type { CaseEventType, EventPayload } from "@/features/cases/events";
import { getDb } from "@/lib/db/client";
import { appendEventRow } from "@/lib/db/events";
import { rebuildProjections } from "@/lib/db/projections/case-view";
import { generateMusterwerk } from "../../prisma/generators/musterwerk";
import { makeCompany, raise, viewerOf, type Company, type Who } from "./anonymous-company";

const h = vi.hoisted(() => ({ whole: false, viewer: null as Viewer | null }));
vi.mock("@/features/auth/session", () => ({ getViewer: async () => h.viewer, getViewerFor: async () => h.viewer }));
vi.mock("@/lib/db/viewer-log", async (load) => {
  const real = await load<typeof import("@/lib/db/viewer-log")>();
  const on: typeof real.loadLogOn = (companyId, viewer, target, now, seed) => (h.whole ? real.loadLogFor(companyId, viewer, now, seed) : real.loadLogOn(companyId, viewer, target, now, seed));
  return { ...real, loadLogOn: on };
});
import { ideaReader, ideaWriter, openProject, projectReader, projectWriter } from "@/server/files/access";

const db = getDb();
const SLUG = "files-part", BIG = "files-part-big";
const FOLDER = "https://t.sharepoint.com/sites/a/";
const CAN_WRITE = ["Files.ReadWrite.All"], CAN_READ = ["Files.Read.All"];
let co: Company, bigId = "", n = 0;

const said = (a: unknown): string => (typeof a === "string" ? a : "folder");
/** What this person is answered about this id by each check, read the new way, after comparing it with the old. */
async function ask(who: Viewer, id: string): Promise<{ readIdea: string; writeIdea: string; readProject: string; writeProject: string }> {
  h.viewer = who;
  const all = async () => {
    const opened = await openProject(id);
    // `number` counts the projects of the log it is reduced from (loadLogAround); no caller of this check reads it.
    const project = opened && { ...opened.project, number: 0 };
    return { readIdea: await ideaReader(id), writeIdea: await ideaWriter(id), readProject: await projectReader(id), writeProject: await projectWriter(id), project };
  };
  h.whole = true;
  const before = await all();
  h.whole = false;
  const now = await all();
  expect(now, `${who.name} (${who.role}) on ${id}`).toEqual(before);
  return { readIdea: said(now.readIdea), writeIdea: said(now.writeIdea), readProject: said(now.readProject), writeProject: said(now.writeProject) };
}

async function add(companyId: string, type: CaseEventType, target: string, by: string | null, payload: EventPayload = {}) {
  const r = await appendEventRow(companyId, { id: `fp${++n}`, day: 0, type, actor: by ?? "system:files", targetId: target, payload }, { actorUserId: by });
  expect(r.ok, type).toBe(true);
  return `fp${n}`;
}
const connect = (companyId: string, userId: string, scopes: string[]) => db.connection.create({ data: { companyId, userId, provider: "m365", scopes, refreshTokenSealed: "sealed" } });
const sharepoint = (name: string): EventPayload => ({ system: "sharepoint", url: FOLDER + name });

beforeAll(async () => {
  await db.company.deleteMany({ where: { slug: { in: [SLUG, BIG] } } });
  co = await makeCompany(SLUG);
  // Lars holds the desk every idea goes to; Dana is the leader above Jonas, who raises.
  const u = co.user, desk = { assignee: "Quality lead", assigneeRoleHolderId: co.seat.lars };
  const lead = { answer: "yes" as const, lead: "Shift lead", leadUserId: u.dana };
  const idea = (id: string, extra: EventPayload = {}) => add(co.id, "case.raised", id, u.jonas, raise(id, { ...desk, ...extra }));
  await idea("i-open", { visibility: "everyone" });
  await idea("i-line");
  await idea("i-private", { visibility: "private" });
  await idea("i-custom", { visibility: "custom", seenBy: ["Kim Weber"], seenByUserIds: [u.kim] });
  await idea("i-bare", { visibility: "everyone" }); // no folder
  await idea("i-merged", { visibility: "everyone" });
  await add(co.id, "case.merged", "i-merged", u.lars, { into: "i-open" });
  for (const id of ["i-no", "i-back", "i-old"]) await idea(id, { visibility: "everyone" });
  for (const id of ["i-no", "i-old"]) await add(co.id, "case.decided", id, u.lars, { answer: "no", category: "no-budget", reason: "Not this year" });
  // Projects: a running one of two ideas, a private one, drafts, one that waits for approvals, stopped ones.
  for (const [id, vis] of [["j-run", "everyone"], ["j-run-2", "custom"], ["j-private", "private"], ["j-draft", "everyone"], ["j-draft-private", "private"], ["j-waits", "everyone"], ["j-stop", "everyone"], ["j-stop-draft", "everyone"]] as const)
    await idea(id, { visibility: vis, ...(vis === "custom" ? { seenByUserIds: [u.kim] } : {}) });
  await add(co.id, "case.decided", "j-run", u.lars, { ...lead, projectId: "p-run", title: "Run" });
  await add(co.id, "case.decided", "j-run-2", u.lars, { ...lead, projectId: "p-run" });
  await add(co.id, "project.member", "p-run", u.dana, { name: "Kim Weber", userId: u.kim, on: true });
  await add(co.id, "case.decided", "j-private", u.lars, { ...lead, projectId: "p-private", title: "Private" });
  await add(co.id, "case.decided", "j-draft", u.lars, { ...lead, projectId: "p-draft", title: "Draft", draft: true });
  await add(co.id, "project.invited", "p-draft", u.lars, { userId: u.kim, role: "member" });
  await add(co.id, "case.decided", "j-draft-private", u.lars, { ...lead, projectId: "p-draft-private", title: "Draft", draft: true });
  await add(co.id, "case.provisional", "j-waits", u.lars, { approvals: [{ kind: "role", roleId: (await db.orgRole.findFirstOrThrow({ where: { companyId: co.id, title: "Plant manager" } })).id }], stepDueDay: 9, ...lead, projectId: "p-waits", title: "Waits" });
  await add(co.id, "case.decided", "j-stop", u.lars, { ...lead, projectId: "p-stop", title: "Stop" });
  await add(co.id, "project.stopped", "p-stop", u.dana, { why: "No budget" });
  await add(co.id, "case.reopened", "j-stop", u.dana, { why: "stopped" });
  await add(co.id, "case.decided", "j-stop-draft", u.lars, { ...lead, projectId: "p-stop-draft", title: "Stop", draft: true });
  await add(co.id, "project.stopped", "p-stop-draft", u.lars, { why: "No budget" });
  for (const id of IDEAS) if (id !== "i-bare") await add(co.id, "case.folder", id, null, sharepoint(id));
  for (const id of PROJECTS) await add(co.id, "project.linked", id, null, sharepoint(id));
  await rebuildProjections(co.id);
  for (const id of Object.values(u)) await connect(co.id, id, CAN_WRITE);

  ({ companyId: bigId } = await generateMusterwerk(db, { slug: BIG, people: 250, weeks: 16, seed: 9, now: new Date() }));
}, 240_000);
afterAll(async () => {
  await db.company.deleteMany({ where: { slug: { in: [SLUG, BIG] } } });
  await db.$disconnect();
});

const IDEAS = ["i-open", "i-line", "i-private", "i-custom", "i-bare", "i-merged", "i-no", "i-back", "i-old", "j-run", "j-run-2", "j-private", "j-draft", "j-draft-private", "j-waits", "j-stop", "j-stop-draft"];
const PROJECTS = ["p-run", "p-private", "p-draft", "p-draft-private", "p-waits", "p-stop", "p-stop-draft"];
const EVERYBODY: Who[] = ["jonas", "kim", "dana", "lars", "mira"];
const as = (who: Who, role?: Viewer["role"]): Viewer => ({ ...viewerOf(co, who), ...(role ? { role } : {}) });

describe("the raiser, a picked person, the desk, the lead, a manager and an outsider", () => {
  it("get the same answer as from their whole log, about every idea and project", async () => {
    const seen = new Set<string>();
    for (const who of EVERYBODY) for (const id of [...IDEAS, ...PROJECTS, "nobody-has-this"]) for (const a of Object.values(await ask(as(who), id))) seen.add(a);
    expect([...seen].sort()).toEqual(["folder", "no-access", "not-connected"]);
  }, 120_000);

  it("a private idea is its raiser's and its desk's; a manager gets no access", async () => {
    expect(await ask(as("jonas"), "i-private")).toMatchObject({ readIdea: "folder", writeIdea: "folder" });
    expect(await ask(as("lars"), "i-private")).toMatchObject({ readIdea: "folder", writeIdea: "folder" });
    for (const who of ["mira", "kim", "dana"] as const) expect(await ask(as(who), "i-private"), who).toMatchObject({ readIdea: "no-access", writeIdea: "no-access" });
  });

  it("a picked person reads the idea and may not write it; who was not picked gets no access", async () => {
    expect(await ask(as("kim"), "i-custom")).toMatchObject({ readIdea: "folder", writeIdea: "no-access" });
    expect(await ask(as("dana"), "i-custom")).toMatchObject({ readIdea: "no-access" });
  });

  it("an idea without a folder is not connected, for those who may open it only", async () => {
    expect(await ask(as("lars"), "i-bare")).toMatchObject({ readIdea: "not-connected", writeIdea: "not-connected" });
    expect(await ask(as("kim"), "nobody-has-this")).toMatchObject({ readIdea: "no-access", readProject: "no-access" });
  });

  it("the lead writes the project's files, a stranger to a private one reads nothing", async () => {
    expect(await ask(as("dana"), "p-run")).toMatchObject({ readProject: "folder", writeProject: "folder" });
    expect(await ask(as("mira"), "p-private")).toMatchObject({ readProject: "no-access", writeProject: "no-access" });
  });

  it("whoever is not on a draft does not get its folder", async () => {
    expect(await ask(as("dana"), "p-draft")).toMatchObject({ readProject: "folder" });
    expect((await ask(as("jonas"), "p-draft")).readProject).not.toBe("folder");
  });
});

describe("the Microsoft sign-in", () => {
  it.each([["read-only", CAN_READ], ["not-connected", null]] as const)("%s, the same both ways", async (refusal, scopes) => {
    const where = { companyId: co.id, userId: co.user.dana };
    await db.connection.deleteMany({ where });
    if (scopes) await connect(co.id, co.user.dana, [...scopes]);
    expect(await ask(as("dana"), "p-run")).toMatchObject({ readProject: "folder", writeProject: refusal });
    for (const id of [...IDEAS, ...PROJECTS]) await ask(as("dana"), id);
    await db.connection.deleteMany({ where });
    await connect(co.id, co.user.dana, CAN_WRITE);
  }, 60_000);
});

describe("access that was just taken away", () => {
  const everything = async (who: Who, role?: Viewer["role"]) => { for (const id of [...IDEAS, ...PROJECTS]) await ask(as(who, role), id); };

  it("a manager who is a member now", async () => {
    expect(await ask(as("mira"), "i-line")).toMatchObject({ readIdea: "folder" });
    await everything("mira", "member");
    expect(await ask(as("kim"), "i-line")).toMatchObject({ readIdea: "no-access" });
  });

  it("a member taken off the project", async () => {
    expect(await ask(as("kim"), "p-run")).toMatchObject({ readProject: "folder" });
    await add(co.id, "project.member", "p-run", co.user.dana, { name: "Kim Weber", userId: co.user.kim, on: false });
    await everything("kim");
  });

  it("an idea handed to another desk", async () => {
    expect(await ask(as("lars"), "i-line")).toMatchObject({ readIdea: "folder", writeIdea: "folder" });
    await add(co.id, "case.handed", "i-line", co.user.lars, { to: "Plant manager", toRoleHolderId: co.seat.mira, why: "This one is yours" });
    expect(await ask(as("lars"), "i-line")).toMatchObject({ writeIdea: "no-access" });
    await everything("lars");
  });

  it("a desk whose seat somebody else holds now", async () => {
    await db.orgRoleHolder.updateMany({ where: { id: co.seat.lars, companyId: co.id }, data: { userId: co.user.kim } });
    await rebuildProjections(co.id);
    expect(await ask(as("lars"), "i-private")).toMatchObject({ readIdea: "no-access", writeIdea: "no-access" });
    expect(await ask(as("kim"), "i-private")).toMatchObject({ readIdea: "folder", writeIdea: "folder" });
    for (const who of EVERYBODY) await everything(who);
  }, 60_000);

  it("somebody who is signed out", async () => {
    h.viewer = null;
    for (const whole of [true, false]) {
      h.whole = whole;
      expect([await ideaReader("i-open"), await ideaWriter("i-open"), await projectReader("p-run"), await projectWriter("p-run"), await openProject("p-run")]).toEqual(["no-access", "no-access", "no-access", "no-access", null]);
    }
  });
});

describe("the window", () => {
  it("a closed idea older than the window is no longer listed, nor is the project it opened", async () => {
    expect(await ask(as("mira"), "i-old")).toMatchObject({ readIdea: "folder" });
    await db.caseView.updateMany({ where: { companyId: co.id, caseId: { in: ["i-old", "j-run", "j-run-2"] } }, data: { open: false, lastDay: -4000 } });
    for (const who of EVERYBODY) {
      expect(await ask(as(who), "i-old"), who).toMatchObject({ readIdea: "no-access", writeIdea: "no-access" });
      expect(await ask(as(who), "p-run"), who).toMatchObject({ readProject: "no-access", writeProject: "no-access" });
    }
  }, 60_000);

  it("a case the 500 newest push out", async () => {
    const row = await db.caseView.findFirstOrThrow({ where: { companyId: co.id, caseId: "i-open" } });
    const { updatedAt, ...like } = row;
    void updatedAt;
    await db.caseView.createMany({ data: Array.from({ length: 520 }, (_, i) => ({ ...like, caseId: `a-filler-${i}`, lastDay: like.lastDay + 1, accessKeys: ["all"] })) });
    expect(await ask(as("mira"), "i-open")).toMatchObject({ readIdea: "no-access" });
    for (const who of EVERYBODY) for (const id of [...IDEAS, ...PROJECTS]) await ask(as(who), id);
    await db.caseView.deleteMany({ where: { companyId: co.id, caseId: { startsWith: "a-filler-" } } });
  }, 60_000);

  it("a company that is not projected yet", async () => {
    await db.caseView.deleteMany({ where: { companyId: co.id } });
    for (const who of EVERYBODY) for (const id of [...IDEAS, ...PROJECTS]) await ask(as(who), id);
  }, 60_000);
});

describe("a generated company", () => {
  it.each(["member", "leader", "manager"] as const)("a %s is answered the same about ideas and projects all over it", async (role) => {
    const rows = await db.caseView.findMany({ where: { companyId: bigId }, select: { caseId: true, fromUserId: true }, orderBy: { caseId: "asc" } });
    const yes = await db.caseEvent.findMany({ where: { companyId: bigId, type: "case.decided" }, select: { targetId: true, payload: true }, orderBy: { seq: "asc" } });
    const projects = yes.flatMap((e) => { const id = (e.payload as EventPayload).projectId; return id ? [{ id, source: e.targetId! }] : []; });
    const every = <T,>(list: readonly T[], k: number) => list.filter((_, i) => i % Math.max(1, Math.floor(list.length / k)) === 0).slice(0, k);
    if (role === "member") for (const { id } of projects) await add(bigId, "project.linked", id, null, sharepoint(id));
    if (role === "member") for (const { caseId } of every(rows, 40)) await add(bigId, "case.folder", caseId, null, sharepoint(caseId));
    const people = every(await db.user.findMany({ where: { companyId: bigId, role, active: true }, orderBy: { id: "asc" } }), 5);
    const seen: Record<string, number> = {};
    for (const [i, p] of people.entries()) {
      if (i % 3 !== 2) await connect(bigId, p.id, i % 3 ? CAN_READ : CAN_WRITE);
      const who: Viewer = { userId: p.id, companyId: bigId, companySlug: BIG, name: p.name, handle: p.handle, role, epoch: 0, issuedAt: 0 };
      const own = rows.filter((r) => r.fromUserId === p.id).map((r) => r.caseId).slice(0, 5);
      const mine = projects.filter((x) => own.includes(x.source)).map((x) => x.id);
      for (const id of new Set([...own, ...mine, ...every(rows, 12).map((r) => r.caseId), ...every(projects, 12).map((x) => x.id)])) {
        for (const a of Object.values(await ask(who, id))) seen[a] = (seen[a] ?? 0) + 1;
      }
    }
    expect(seen["no-access"], JSON.stringify(seen)).toBeGreaterThan(0);
    if (role !== "member") expect(seen.folder, JSON.stringify(seen)).toBeGreaterThan(0);
  }, 240_000);
});
