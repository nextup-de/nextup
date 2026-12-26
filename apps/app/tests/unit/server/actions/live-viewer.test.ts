// Review of 18 Dec 2026, finding 4: the file and SharePoint actions take no company slug and read the viewer from the
// cookie. A signed cookie of a person who was deactivated, or whose role or session epoch moved, must not open them:
// every one asks the database (getViewerFor) and stops before it reads anything.
import { beforeEach, describe, expect, it, vi } from "vitest";

const cookieViewer = { userId: "u1", companyId: "c1", companySlug: "acme", name: "Gone", handle: null, role: "member" as const, epoch: 0, issuedAt: 0 };
const spies = vi.hoisted(() => ({
  getViewerFor: vi.fn(async (): Promise<unknown> => null),
  loadSeed: vi.fn(async () => null),
  graphAccessToken: vi.fn(async () => null),
}));

vi.mock("@/features/auth/session", () => ({ getViewer: async () => cookieViewer, getViewerFor: spies.getViewerFor }));
vi.mock("@/lib/db/client", () => ({ hasDatabase: () => true, getDb: () => ({}) }));
vi.mock("@/lib/db/companies", () => ({ loadSeed: spies.loadSeed }));
vi.mock("@/server/connectors/graph-token", () => ({ graphAccessToken: spies.graphAccessToken }));

const { projectFolderAction } = await import("@/server/actions/project-files");
const { ideaFolderAction } = await import("@/server/actions/idea-files");
const { uploadAccessAction } = await import("@/server/actions/project-files-upload");
const { ideaUploadAccessAction } = await import("@/server/actions/idea-files-upload");
const { deleteFileAction } = await import("@/server/actions/project-files-remove");
const { projectAttachmentsAction } = await import("@/server/actions/project-attachments");
const { searchFoldersAction } = await import("@/server/actions/folder-picker");

const state = (a: unknown) => (typeof a === "string" ? a : (a as { state: string }).state);

describe("file actions: a cookie the database no longer backs opens nothing", () => {
  beforeEach(() => {
    spies.getViewerFor.mockClear();
    spies.loadSeed.mockClear();
    spies.graphAccessToken.mockClear();
  });

  it.each([
    ["project folder", () => projectFolderAction("p1", "")],
    ["idea folder", () => ideaFolderAction("c_1", "")],
    ["project upload", () => uploadAccessAction("p1")],
    ["idea upload", () => ideaUploadAccessAction("c_1")],
    ["delete a file", () => deleteFileAction("p1", "item1")],
    ["project attachments", () => projectAttachmentsAction("p1")],
  ])("%s: no access, nothing read", async (_name, run) => {
    expect(state(await run())).toBe("no-access");
    expect(spies.getViewerFor).toHaveBeenCalledWith("acme");
    expect(spies.loadSeed).not.toHaveBeenCalled();
  });

  it("folder picker: no access, no Microsoft token asked for", async () => {
    expect(state(await searchFoldersAction("Budget"))).toBe("no-access");
    expect(spies.getViewerFor).toHaveBeenCalledWith("acme");
    expect(spies.graphAccessToken).not.toHaveBeenCalled();
  });
});
