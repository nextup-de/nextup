"use server";
// Deleting a file of a project's SharePoint folder: as the signed-in person, through their own
// Microsoft token. The viewer must belong to the company, read the project, may append project.linked and hold a
// grant that can write (projectWriter, server/files/access.ts), as for an upload. Never throws.
import { orWhenFailing, projectWriter } from "@/server/files/access";
import { removeItem } from "@/server/files/remove";
import { z } from "zod";
import { parseInput } from "./input";

export type DeleteAnswer = { state: "ok" | "gone" | "not-connected" | "no-access" | "offline" | "read-only" };

const DeleteInput = z.tuple([z.string(), z.string()]);

export async function deleteFileAction(projectId: string, itemId: string): Promise<DeleteAnswer> {
  if (!parseInput(DeleteInput, [projectId, itemId])) return { state: "no-access" };
  return orWhenFailing<DeleteAnswer, DeleteAnswer>("[files] delete check", { state: "offline" }, async () => {
    const writer = await projectWriter(projectId);
    if (typeof writer === "string") return { state: writer };
    return removeItem({ companyId: writer.companyId, userId: writer.userId }, writer.shareId, itemId);
  });
}
