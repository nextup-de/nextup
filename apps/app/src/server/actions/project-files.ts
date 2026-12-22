"use server";
// Reading a project's SharePoint folder for the page: as the signed-in person, through their own
// Microsoft token. The viewer must belong to the company and be allowed to read the project (server/files/access.ts); anything else, and a
// path that tries to leave the folder, is no-access. Never throws.
import type { FolderAnswer, VersionsAnswer } from "@/features/files/items";
import { safePath } from "@/features/files/upload";
import { orWhenFailing, projectReader } from "@/server/files/access";
import { listFolder, versionsOf } from "@/server/files/graph-files";
import { z } from "zod";
import { parseInput } from "./input";

const FolderInput = z.tuple([z.string(), z.string(), z.string().nullable().optional()]);
const VersionsInput = z.tuple([z.string(), z.string()]);

const readerFor = (projectId: string) => orWhenFailing("[files] project read", "no-access" as const, () => projectReader(projectId));

export async function projectFolderAction(projectId: string, path: string, next?: string | null): Promise<FolderAnswer> {
  if (!parseInput(FolderInput, [projectId, path, next])) return { state: "no-access" };
  if (!safePath(path)) return { state: "no-access" };
  const reader = await readerFor(projectId);
  if (typeof reader === "string") return { state: reader };
  return listFolder(reader, reader.shareId, path, next);
}

export async function fileVersionsAction(projectId: string, itemId: string): Promise<VersionsAnswer> {
  if (!parseInput(VersionsInput, [projectId, itemId])) return { state: "no-access" };
  const reader = await readerFor(projectId);
  if (typeof reader === "string") return { state: reader };
  return versionsOf(reader, reader.shareId, itemId);
}
