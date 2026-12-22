// The access rule of the six file actions, one table: what each answers in every situation, and that nothing outside is called unless the
// answer is "open". The actions differ on purpose (reading, writing, the Jira group), so a difference that appears here is a change of rights.
import { beforeEach, describe, expect, it, vi } from "vitest";

const VIEWER = { userId: "u1", companyId: "c1", companySlug: "acme", role: "member" };
const LINK = "https://t.sharepoint.com/sites/a/Supplier";
const m = vi.hoisted(() => {
  const outside = vi.fn();
  return {
    db: true,
    viewer: null as unknown,
    seed: null as unknown,
    log: null as unknown,
    state: { projects: [] as unknown[], cases: [] as unknown[] },
    scopes: null as string[] | null,
    loadLogFor: vi.fn(),
    reduce: vi.fn(),
    mayProject: vi.fn(),
    mayCase: vi.fn(),
    flag: vi.fn(),
    /** Every call that leaves the app: Graph and Jira. */
    outside,
    ask: async (...args: unknown[]) => { outside(...args); return { state: "ok" }; },
  };
});
vi.mock("@/features/auth/session", () => ({ getViewer: async () => m.viewer, getViewerFor: async () => m.viewer }));
vi.mock("@/lib/db/client", () => ({ hasDatabase: () => m.db, getDb: () => ({ connection: { findFirst: async (q: unknown) => { expect(q).toEqual({ where: { companyId: "c1", userId: "u1", provider: "m365" }, select: { scopes: true } }); return m.scopes && { scopes: m.scopes }; } } }) }));
vi.mock("@/lib/db/companies", () => ({ loadSeed: async () => m.seed }));
vi.mock("@/lib/db/viewer-log", () => ({ loadLogFor: m.loadLogFor, seedForViewer: (seed: object, caseIds: unknown, projectIds: unknown) => ({ ...seed, cutTo: [caseIds, projectIds] }) }));
vi.mock("@/features/cases/reducer", () => ({ reduce: m.reduce }));
vi.mock("@/features/projects/permissions", () => ({ mayAppendProject: m.mayProject }));
vi.mock("@/features/cases/permissions", () => ({ mayAppend: m.mayCase }));
vi.mock("@/features/flags", () => ({ isEnabled: m.flag }));
vi.mock("@/server/files/graph-files", () => ({ listFolder: m.ask, versionsOf: m.ask }));
vi.mock("@/server/files/remove", () => ({ removeItem: m.ask }));
vi.mock("@/server/files/upload", () => ({ CHUNK: 655_360, SMALL_MAX: 800_000, uploadSmall: m.ask, createSession: m.ask, putChunk: m.ask, cancelSession: m.ask }));
vi.mock("@/server/jira/attachments", () => ({ jiraConnFor: async () => null, readAttachments: m.ask }));

import { ideaFolderAction } from "@/server/actions/idea-files";
import { ideaCancelUploadAction, ideaStartUploadAction, ideaUploadAccessAction, ideaUploadChunkAction, ideaUploadSmallAction } from "@/server/actions/idea-files-upload";
import { projectAttachmentsAction } from "@/server/actions/project-attachments";
import { fileVersionsAction, projectFolderAction } from "@/server/actions/project-files";
import { deleteFileAction } from "@/server/actions/project-files-remove";
import { cancelUploadAction, startUploadAction, uploadAccessAction, uploadChunkAction, uploadSmallAction } from "@/server/actions/project-files-upload";

const small = () => { const f = new FormData(); f.set("name", "a.txt"); f.set("file", new Blob(["x"])); return f; };
const chunk = () => { const f = new FormData(); f.set("uploadUrl", "https://up"); f.set("start", "0"); f.set("total", "1"); f.set("chunk", new Blob(["x"])); return f; };
type Run = (id: string) => Promise<{ state: string } | void>;
const PROJECT_READ: Record<string, Run> = { folder: (id) => projectFolderAction(id, ""), versions: (id) => fileVersionsAction(id, "i1") };
const PROJECT_UPLOAD: Record<string, Run> = {
  access: uploadAccessAction, small: (id) => uploadSmallAction(id, "", small()), start: (id) => startUploadAction(id, "", "a.txt"), chunk: (id) => uploadChunkAction(id, chunk()),
};
const PROJECT_REMOVE: Record<string, Run> = { remove: (id) => deleteFileAction(id, "i1") };
const ATTACHMENTS: Record<string, Run> = { attachments: projectAttachmentsAction };
const IDEA_READ: Record<string, Run> = { "idea folder": (id) => ideaFolderAction(id, "") };
const IDEA_UPLOAD: Record<string, Run> = {
  "idea access": ideaUploadAccessAction, "idea small": (id) => ideaUploadSmallAction(id, "", small()), "idea start": (id) => ideaStartUploadAction(id, "", "a.txt"), "idea chunk": (id) => ideaUploadChunkAction(id, chunk()),
};

const setLog = (caseIds: string[] | null, projectIds: string[] | null) => m.loadLogFor.mockResolvedValue({ log: "LOG", caseIds, projectIds });
beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(m, { db: true, viewer: VIEWER, seed: { seats: [] }, scopes: ["Files.ReadWrite.All"] });
  m.state = { projects: [{ id: "x1", links: [{ system: "sharepoint", url: LINK, stepId: null }] }], cases: [{ id: "x1", folder: LINK }] };
  setLog(["x1"], ["x1"]);
  m.reduce.mockImplementation(() => m.state);
  m.mayProject.mockReturnValue({ ok: true });
  m.mayCase.mockReturnValue({ ok: true });
  m.flag.mockResolvedValue(true);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

const NOBODY: [string, () => void, string?][] = [
  ["an empty id", () => {}, ""],
  ["an id that is too long", () => {}, "x".repeat(65)],
  ["no database", () => { m.db = false; }],
  ["signed out, or a cookie the database no longer backs", () => { m.viewer = null; }],
  ["an unknown company", () => { m.seed = null; }],
  ["not among the ones the viewer may open", () => setLog(["other"], ["other"])],
  ["listed but not there", () => { m.state = { projects: [], cases: [] }; }],
];
const ALL = { ...PROJECT_READ, ...PROJECT_UPLOAD, ...PROJECT_REMOVE, ...ATTACHMENTS, ...IDEA_READ, ...IDEA_UPLOAD };
const each = (runs: Record<string, Run>) => Object.entries(runs);

describe("every file action", () => {
  describe.each(NOBODY)("%s: no access, nothing outside is asked", (_n, set, id = "x1") => {
    it.each(each(ALL))("%s", async (_name, run) => {
      set();
      expect(await run(id)).toEqual({ state: "no-access" });
      expect(m.outside).not.toHaveBeenCalled();
    });
  });
  it.each(each(ALL))("%s: open to a viewer who holds it all; read with the viewer's own cut of the seed", async (_name, run) => {
    expect(await run("x1")).toEqual({ state: "ok" });
    expect(m.loadLogFor).toHaveBeenCalledWith("c1", VIEWER, expect.any(Date), m.seed);
    expect(m.reduce).toHaveBeenCalledWith({ seats: [], cutTo: [["x1"], ["x1"]] }, "LOG");
  });
  it.each(each(ALL))("%s: a company that is not projected yet shows its whole log to every member", async (_name, run) => {
    setLog(null, null);
    expect(await run("x1")).toEqual({ state: "ok" });
    expect(m.reduce).toHaveBeenCalledWith({ seats: [] }, "LOG");
  });
  it("a project is looked up among the projects, an idea among the cases", async () => {
    setLog(["x1"], []);
    for (const run of Object.values({ ...PROJECT_READ, ...PROJECT_UPLOAD, ...PROJECT_REMOVE, ...ATTACHMENTS })) expect(await run("x1")).toEqual({ state: "no-access" });
    setLog([], ["x1"]);
    for (const run of Object.values({ ...IDEA_READ, ...IDEA_UPLOAD })) expect(await run("x1")).toEqual({ state: "no-access" });
  });
});

describe("the folder", () => {
  it.each(each({ ...PROJECT_READ, ...PROJECT_UPLOAD, ...PROJECT_REMOVE, ...IDEA_READ, ...IDEA_UPLOAD }))("%s: without a SharePoint folder, or with a link that is none, not connected", async (_name, run) => {
    m.state = { projects: [{ id: "x1", links: [] }], cases: [{ id: "x1", folder: null }] };
    expect(await run("x1")).toEqual({ state: "not-connected" });
    m.state = { projects: [{ id: "x1", links: [{ system: "sharepoint", url: "https://evil.example/x", stepId: null }] }], cases: [{ id: "x1", folder: "https://evil.example/x" }] };
    expect(await run("x1")).toEqual({ state: "not-connected" });
    expect(m.outside).not.toHaveBeenCalled();
  });
  it("the attachments need no folder but the flag", async () => {
    m.state = { projects: [{ id: "x1", links: [] }], cases: [] };
    expect(await projectAttachmentsAction("x1")).toEqual({ state: "ok" });
    m.flag.mockResolvedValue(false);
    m.outside.mockClear();
    expect(await projectAttachmentsAction("x1")).toEqual({ state: "not-connected" });
    expect(m.flag).toHaveBeenCalledWith("acme", "projectPages");
    expect(m.outside).not.toHaveBeenCalled();
  });
});

describe("the right to write", () => {
  it.each(each({ ...PROJECT_UPLOAD, ...PROJECT_REMOVE }))("%s: the right to change the project's folder link", async (_name, run) => {
    m.mayProject.mockReturnValue({ ok: false });
    expect(await run("x1")).toEqual({ state: "no-access" });
    expect(m.mayProject).toHaveBeenCalledWith(expect.objectContaining({ role: "member", userId: "u1" }), { type: "project.linked", target: "x1", payload: { system: "sharepoint", url: LINK } }, m.state);
    expect(m.outside).not.toHaveBeenCalled();
  });
  it.each(each(IDEA_UPLOAD))("%s: whoever may revise the idea or add its steps", async (_name, run) => {
    const only = (type: string | null) => m.mayCase.mockImplementation((_a: unknown, e: { type: string }) => ({ ok: e.type === type }));
    only(null);
    expect(await run("x1")).toEqual({ state: "no-access" });
    expect(m.mayCase.mock.calls.map((c) => c[1])).toEqual([
      { type: "case.revised", target: "x1", payload: { body: "-" } }, { type: "case.step.added", target: "x1", payload: { stepKind: "own", title: "-" } },
    ]);
    expect(m.outside).not.toHaveBeenCalled();
    for (const type of ["case.revised", "case.step.added"]) { only(type); expect(await run("x1")).toEqual({ state: "ok" }); }
  });
  it.each(each({ ...PROJECT_UPLOAD, ...PROJECT_REMOVE, ...IDEA_UPLOAD }))("%s: a Microsoft sign-in that can write", async (_name, run) => {
    m.scopes = null;
    expect(await run("x1")).toEqual({ state: "not-connected" });
    m.scopes = ["Files.Read.All"];
    expect(await run("x1")).toEqual({ state: "read-only" });
    expect(m.outside).not.toHaveBeenCalled();
  });
  it.each(each({ ...PROJECT_READ, ...ATTACHMENTS, ...IDEA_READ }))("%s: reading asks for neither", async (_name, run) => {
    m.mayProject.mockReturnValue({ ok: false });
    m.mayCase.mockReturnValue({ ok: false });
    m.scopes = null;
    expect(await run("x1")).toEqual({ state: "ok" });
  });
});

describe("a check that fails", () => {
  beforeEach(() => { m.loadLogFor.mockRejectedValue(new Error("db down")); });
  it.each(each({ ...PROJECT_READ, ...IDEA_READ }))("%s: no access", async (_name, run) => {
    expect(await run("x1")).toEqual({ state: "no-access" });
  });
  it.each(each({ ...PROJECT_UPLOAD, ...PROJECT_REMOVE, ...ATTACHMENTS, ...IDEA_UPLOAD }))("%s: offline", async (_name, run) => {
    expect(await run("x1")).toEqual({ state: "offline" });
  });
});

describe("an upload", () => {
  it.each([
    ["project", uploadChunkAction, cancelUploadAction, uploadSmallAction, startUploadAction],
    ["idea", ideaUploadChunkAction, ideaCancelUploadAction, ideaUploadSmallAction, ideaStartUploadAction],
  ])("%s: every chunk and the cancel check access again; a path or name outside the folder is refused before", async (_n, sendChunk, cancel, sendSmall, start) => {
    for (let i = 0; i < 3; i++) await sendChunk("x1", chunk());
    expect(m.loadLogFor).toHaveBeenCalledTimes(3);
    m.viewer = null;
    m.outside.mockClear();
    expect(await sendChunk("x1", chunk())).toEqual({ state: "no-access" });
    await cancel("x1", "https://up");
    expect(m.outside).not.toHaveBeenCalled();
    m.viewer = VIEWER;
    await cancel("x1", "https://up");
    expect(m.outside).toHaveBeenCalledWith("https://up");
    m.loadLogFor.mockClear();
    for (const path of ["../other", "a/../../b", "a/./b", "a\\b", "a\nb", "x".repeat(401)]) {
      expect(await sendSmall("x1", path, small())).toEqual({ state: "no-access" });
      expect(await start("x1", path, "a.txt")).toEqual({ state: "no-access" });
      expect(await projectFolderAction("x1", path)).toEqual({ state: "no-access" });
      expect(await ideaFolderAction("x1", path)).toEqual({ state: "no-access" });
    }
    expect(await start("x1", "", "..")).toEqual({ state: "no-access" });
    const big = chunk(); big.set("chunk", new Blob([new Uint8Array(655_361)]));
    expect(await sendChunk("x1", big)).toEqual({ state: "no-access" });
    const bad = chunk(); bad.set("start", "-1");
    expect(await sendChunk("x1", bad)).toEqual({ state: "no-access" });
    expect(m.loadLogFor).not.toHaveBeenCalled();
  });
});
