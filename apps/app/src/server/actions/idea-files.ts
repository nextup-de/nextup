"use server";
// Reading an idea's own SharePoint folder for its Files page (Paper "Progress · idea · Files"; Kevin, 1 Dec 2026): the folder the folder job
// made when it was raised (case.folder, server/files/auto-folder.ts), as the signed-in person, through their own Microsoft token - as a
// project's Files page reads its folder (server/actions/project-files.ts). The viewer must belong to the company and may open the idea
// (ideaReader, server/files/access.ts); anything else, and a path that tries to leave the folder, is no-access. Never throws.
import type { FolderAnswer } from "@/features/files/items";
import { safePath } from "@/features/files/upload";
import { ideaReader, orWhenFailing } from "@/server/files/access";
import { listFolder } from "@/server/files/graph-files";
import { z } from "zod";
import { parseInput } from "./input";

const FolderInput = z.tuple([z.string(), z.string(), z.string().nullable().optional()]);

export async function ideaFolderAction(caseId: string, path: string, next?: string | null): Promise<FolderAnswer> {
  if (!parseInput(FolderInput, [caseId, path, next])) return { state: "no-access" };
  if (!safePath(path)) return { state: "no-access" };
  const reader = await orWhenFailing("[files] idea read", "no-access" as const, () => ideaReader(caseId));
  if (typeof reader === "string") return { state: reader };
  return listFolder(reader, reader.shareId, path, next);
}
