"use server";
// Reading an idea's own SharePoint folder for its Files page (Paper "Progress · idea · Files"; Kevin, 1 Dec 2026): the folder the folder job
// made when it was raised (case.folder, server/files/auto-folder.ts), as the signed-in person, through their own Microsoft token - as a
// project's Files page reads its folder (server/actions/project-files.ts). The viewer must belong to the company and may open the idea;
// anything else, and a path that tries to leave the folder, is no-access. Never throws.
import { getViewer } from "@/features/auth/session";
import { reduce } from "@/features/cases/reducer";
import type { FolderAnswer, VersionsAnswer } from "@/features/files/items";
import { ideaShareId } from "@/features/files/idea-folder";
import { hasDatabase } from "@/lib/db/client";
import { loadSeed } from "@/lib/db/companies";
import { loadLogFor, seedForViewer } from "@/lib/db/viewer-log";
import { listFolder, versionsOf } from "@/server/files/graph-files";

type Reader = { companyId: string; userId: string; shareId: string };

async function readerFor(caseId: string): Promise<Reader | "not-connected" | "no-access"> {
  try {
    if (typeof caseId !== "string" || !caseId || caseId.length > 64 || !hasDatabase()) return "no-access";
    const viewer = await getViewer();
    if (!viewer) return "no-access";
    const seed = await loadSeed(viewer.companySlug);
    if (!seed) return "no-access";
    const { log, caseIds, projectIds } = await loadLogFor(viewer.companyId, viewer, new Date(), seed);
    // Projected companies list what this viewer may open; an unprojected one shows its whole log to every member.
    if (caseIds && !caseIds.includes(caseId)) return "no-access";
    const state = reduce(caseIds && projectIds ? seedForViewer(seed, caseIds, projectIds) : seed, log);
    const shareId = ideaShareId(state, caseId);
    if (shareId === undefined) return "no-access";
    return shareId ? { companyId: viewer.companyId, userId: viewer.userId, shareId } : "not-connected";
  } catch (err) {
    console.warn("[files] idea read failed:", err instanceof Error ? err.name : "error");
    return "no-access";
  }
}

/** A path inside the folder: plain segments only, so a name can never climb out of the shared folder. */
const insideFolder = (path: string): boolean =>
  typeof path === "string" && path.length <= 400 && !/[\\\u0000-\u001f]/.test(path) && path.split("/").every((s) => s !== ".." && s !== ".");

export async function ideaFolderAction(caseId: string, path: string, next?: string | null): Promise<FolderAnswer> {
  if (!insideFolder(path)) return { state: "no-access" };
  const reader = await readerFor(caseId);
  if (typeof reader === "string") return { state: reader };
  return listFolder(reader, reader.shareId, path, next);
}

export async function ideaVersionsAction(caseId: string, itemId: string): Promise<VersionsAnswer> {
  const reader = await readerFor(caseId);
  if (typeof reader === "string") return { state: reader };
  return versionsOf(reader, reader.shareId, itemId);
}
