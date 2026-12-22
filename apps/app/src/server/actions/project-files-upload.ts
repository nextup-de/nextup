"use server";
// Uploading into a project's SharePoint folder: as the signed-in person, through their own Microsoft token.
// Every call re-checks the viewer: the company, the project, project.linked rights (who may change the folder's files) and a grant
// that can write (projectWriter, server/files/access.ts). A path or name that would leave the folder is refused. Never throws.
import { projectWriter } from "@/server/files/access";
import { uploadSteps, type AccessAnswer, type ChunkResult, type SessionResult, type UploadResult } from "@/server/files/upload-steps";

const steps = uploadSteps("[files] upload check", projectWriter);

/** What the Upload buttons ask when they open: may this person upload here at all? */
export async function uploadAccessAction(projectId: string): Promise<AccessAnswer> {
  return steps.access(projectId);
}

/** A file of up to 800 KB in one PUT. */
export async function uploadSmallAction(projectId: string, path: string, form: FormData): Promise<UploadResult> {
  return steps.small(projectId, path, form);
}

/** The upload session of a big file. */
export async function startUploadAction(projectId: string, path: string, name: string): Promise<SessionResult> {
  return steps.start(projectId, path, name);
}

/** One chunk of at most 640 KiB. */
export async function uploadChunkAction(projectId: string, form: FormData): Promise<ChunkResult> {
  return steps.chunk(projectId, form);
}

export async function cancelUploadAction(projectId: string, uploadUrl: string): Promise<void> {
  return steps.cancel(projectId, uploadUrl);
}
