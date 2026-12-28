// Who may reach the files of a project or an idea: the one check behind the six file actions (server/actions/project-files*.ts,
// project-attachments.ts, idea-files*.ts). The viewer must be signed in and live, belong to the company, and be allowed to open the project or
// idea; writing asks for the right to change its files and for a Microsoft sign-in that can write, on top. Access code: a change here changes
// what every one of those actions allows (tests/unit/server/actions/files-access.test.ts holds the table).
//
// These functions throw when the database does; each action gives its own answer for that (`orWhenFailing`).
// NOT a "use server" module.
import { canWriteFiles } from "@/features/auth/entra";
import { meFor, type Actor } from "@/features/auth/identity";
import type { Viewer } from "@/features/auth/session";
import { mayAppend } from "@/features/cases/permissions";
import { reduce, type State } from "@/features/cases/reducer";
import type { Seed } from "@/features/company/types";
import { ideaShareId } from "@/features/files/idea-folder";
import { folderOf, projectFolder } from "@/features/files/link";
import { mayAppendProject } from "@/features/projects/permissions";
import type { ReducedProject } from "@/features/projects/types";
import { getDb, hasDatabase } from "@/lib/db/client";
import { loadSeed } from "@/lib/db/companies";
import { loadLogOn, seedForViewer } from "@/lib/db/viewer-log";
import { liveViewer } from "@/server/live-viewer";

/** A SharePoint folder and the person it is opened as. */
export type Folder = { companyId: string; userId: string; shareId: string };
export type ReadRefusal = "not-connected" | "no-access";
export type WriteRefusal = ReadRefusal | "read-only";

type Opened = { viewer: Viewer; seed: Seed; state: State };

/** What hangs together with `id` in the company as the viewer sees it, when `id` is among the projects or cases they may open; null for everybody else. */
async function openedFor(id: string, among: "projectIds" | "caseIds"): Promise<Opened | null> {
  if (typeof id !== "string" || !id || id.length > 64 || !hasDatabase()) return null;
  const viewer = await liveViewer();
  if (!viewer) return null;
  const seed = await loadSeed(viewer.companySlug);
  if (!seed) return null;
  const loaded = await loadLogOn(viewer.companyId, viewer, id, new Date(), seed);
  // Projected companies list what this viewer may open; an unprojected one shows its whole log to every member.
  const listed = loaded[among];
  if (listed && !listed.includes(id)) return null;
  const { log, caseIds, projectIds } = loaded;
  return { viewer, seed, state: reduce(caseIds && projectIds ? seedForViewer(seed, caseIds, projectIds) : seed, log) };
}

/** The project, for a viewer who may read it. */
export async function openProject(projectId: string): Promise<(Opened & { project: ReducedProject }) | null> {
  const opened = await openedFor(projectId, "projectIds");
  const project = opened?.state.projects.find((p) => p.id === projectId);
  return opened && project ? { ...opened, project } : null;
}

const folderFor = (viewer: Viewer, shareId: string): Folder => ({ companyId: viewer.companyId, userId: viewer.userId, shareId });
const actorOf = ({ viewer, seed }: Opened): Actor => ({ role: viewer.role as Actor["role"], userId: viewer.userId, me: meFor(viewer.userId, seed.seats), name: "", handle: null });

/** The folder, when the viewer's own Microsoft sign-in may write files. */
async function writable(viewer: Viewer, shareId: string): Promise<Folder | "not-connected" | "read-only"> {
  const connection = await getDb().connection.findFirst({ where: { companyId: viewer.companyId, userId: viewer.userId, provider: "m365" }, select: { scopes: true } });
  if (!connection) return "not-connected";
  return canWriteFiles(connection.scopes) ? folderFor(viewer, shareId) : "read-only";
}

/** The project's folder, for a viewer who may read the project. */
export async function projectReader(projectId: string): Promise<Folder | ReadRefusal> {
  const opened = await openProject(projectId);
  if (!opened) return "no-access";
  const link = projectFolder(opened.project);
  const shareId = link ? folderOf(link.url) : null;
  return shareId ? folderFor(opened.viewer, shareId) : "not-connected";
}

/** The project's folder, for a viewer who may change its files: whoever may link the folder (project.linked). */
export async function projectWriter(projectId: string): Promise<Folder | WriteRefusal> {
  const opened = await openProject(projectId);
  if (!opened) return "no-access";
  const link = projectFolder(opened.project);
  const shareId = link ? folderOf(link.url) : null;
  if (!link || !shareId) return "not-connected";
  if (!mayAppendProject(actorOf(opened), { type: "project.linked", target: projectId, payload: { system: "sharepoint", url: link.url } }, opened.state).ok) return "no-access";
  return writable(opened.viewer, shareId);
}

/** The idea's own folder, for a viewer who may open the idea. */
export async function ideaReader(caseId: string): Promise<Folder | ReadRefusal> {
  const opened = await openedFor(caseId, "caseIds");
  const shareId = opened ? ideaShareId(opened.state, caseId) : undefined;
  if (!opened || shareId === undefined) return "no-access";
  return shareId ? folderFor(opened.viewer, shareId) : "not-connected";
}

/** The idea's own folder, for whoever may work on the idea before its yes: the raiser, who may revise it, and the desk, which may add its steps. */
export async function ideaWriter(caseId: string): Promise<Folder | WriteRefusal> {
  const opened = await openedFor(caseId, "caseIds");
  const shareId = opened ? ideaShareId(opened.state, caseId) : undefined;
  if (!opened || shareId === undefined) return "no-access";
  if (!shareId) return "not-connected";
  const actor = actorOf(opened);
  const may = (type: string, payload: Record<string, unknown>) => mayAppend(actor, { type, target: caseId, payload }, opened.state).ok;
  if (!may("case.revised", { body: "-" }) && !may("case.step.added", { stepKind: "own", title: "-" })) return "no-access";
  return writable(opened.viewer, shareId);
}

/** What `check` answers, or `failed` when it throws. Logs the kind of error only. */
export async function orWhenFailing<T, F>(what: string, failed: F, check: () => Promise<T>): Promise<T | F> {
  try {
    return await check();
  } catch (err) {
    console.warn(what + " failed:", err instanceof Error ? err.name : "error");
    return failed;
  }
}
