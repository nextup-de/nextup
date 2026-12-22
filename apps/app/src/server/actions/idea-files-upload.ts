"use server";
// Uploading into an idea's own SharePoint folder (Paper "Progress · idea · Files": "+ Add"; Kevin, 1 Dec 2026), as the signed-in person
// through their own Microsoft token - as a project's uploads do (server/actions/project-files-upload.ts). Who may add files: whoever may
// work on the idea before its yes - the raiser, who may revise it (case.revised), and the desk, which may add its steps (case.step.added).
// Every call re-checks the viewer, the idea, that right and a grant that can write (ideaWriter, server/files/access.ts). A path or name that
// would leave the folder is refused. Never throws.
import { ideaWriter } from "@/server/files/access";
import { uploadSteps, type AccessAnswer, type ChunkResult, type SessionResult, type UploadResult } from "@/server/files/upload-steps";

const steps = uploadSteps("[files] idea upload check", ideaWriter);

/** May this person add files to the idea's folder at all? The page asks it before it shows "Add". */
export async function ideaUploadAccessAction(caseId: string): Promise<AccessAnswer> {
  return steps.access(caseId);
}

export async function ideaUploadSmallAction(caseId: string, path: string, form: FormData): Promise<UploadResult> {
  return steps.small(caseId, path, form);
}

export async function ideaStartUploadAction(caseId: string, path: string, name: string): Promise<SessionResult> {
  return steps.start(caseId, path, name);
}

export async function ideaUploadChunkAction(caseId: string, form: FormData): Promise<ChunkResult> {
  return steps.chunk(caseId, form);
}

export async function ideaCancelUploadAction(caseId: string, uploadUrl: string): Promise<void> {
  return steps.cancel(caseId, uploadUrl);
}
