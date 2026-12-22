"use server";
// The Jira attachments of a project, for the Files tool's read-only group. The person must belong to the company and
// read the project (openProject, server/files/access.ts), the flag projectPages must be on, and only then are the
// connection, the project's sync and its links asked. Attachments are read with the company's integration account, not the viewer's own
// Jira identity: the viewer sees what the project's linked issues carry. Never throws.
import { isEnabled } from "@/features/flags";
import type { AttachmentsAnswer } from "@/features/integrations/jira/types";
import { openProject, orWhenFailing } from "@/server/files/access";
import { jiraConnFor, readAttachments } from "@/server/jira/attachments";
import { z } from "zod";
import { parseInput } from "./input";

const AttachmentsInput = z.tuple([z.string()]);

export async function projectAttachmentsAction(projectId: string): Promise<AttachmentsAnswer> {
  if (!parseInput(AttachmentsInput, [projectId])) return { state: "no-access" };
  return orWhenFailing<AttachmentsAnswer, AttachmentsAnswer>("[jira] project attachments", { state: "offline" }, async () => {
    const opened = await openProject(projectId);
    if (!opened) return { state: "no-access" };
    const { viewer, project } = opened;
    // The pages are behind the flag: with it off there is no Jira group to show.
    if (!(await isEnabled(viewer.companySlug, "projectPages"))) return { state: "not-connected" };
    return readAttachments({ id: viewer.companyId }, project, await jiraConnFor(viewer.companyId));
  });
}
