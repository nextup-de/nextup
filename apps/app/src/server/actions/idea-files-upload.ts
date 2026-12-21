"use server";
// Uploading into an idea's own SharePoint folder (Paper "Progress · idea · Files": "+ Add"; Kevin, 1 Dec 2026), as the signed-in person
// through their own Microsoft token - as a project's uploads do (server/actions/project-files-upload.ts). Who may add files: whoever may
// work on the idea before its yes - the raiser, who may revise it (case.revised), and the desk, which may add its steps (case.step.added).
// Every call re-checks the viewer, the idea, that right and a grant that can write. A path or name that would leave the folder is
// refused. Never throws.
import { canWriteFiles } from "@/features/auth/entra";
import { meFor, type Actor } from "@/features/auth/identity";
import { liveViewer } from "@/server/live-viewer";
import { mayAppend } from "@/features/cases/permissions";
import { reduce } from "@/features/cases/reducer";
import { ideaShareId } from "@/features/files/idea-folder";
import { safeName, safePath } from "@/features/files/upload";
import { getDb, hasDatabase } from "@/lib/db/client";
import { loadSeed } from "@/lib/db/companies";
import { loadLogFor, seedForViewer } from "@/lib/db/viewer-log";
import { CHUNK, SMALL_MAX, cancelSession, createSession, putChunk, uploadSmall } from "@/server/files/upload";
import { z } from "zod";
import { parseInput, textForm } from "./input";
import type { ChunkResult, SessionResult, UploadResult } from "./project-files-upload";

type Refusal = "not-connected" | "no-access" | "read-only" | "offline";
type Writer = { companyId: string; userId: string; shareId: string };

// The file fields (`file`, `chunk`) are the actions' own to check; here only that the text fields are text.
const AccessInput = z.tuple([z.string()]);
const SmallInput = z.tuple([z.string(), z.string(), textForm("name")]);
const StartInput = z.tuple([z.string(), z.string(), z.string()]);
const ChunkInput = z.tuple([z.string(), textForm("uploadUrl", "start", "total")]);
const CancelInput = z.tuple([z.string(), z.string()]);

async function writerFor(caseId: string): Promise<Writer | Refusal> {
  try {
    if (typeof caseId !== "string" || !caseId || caseId.length > 64 || !hasDatabase()) return "no-access";
    const viewer = await liveViewer();
    if (!viewer) return "no-access";
    const seed = await loadSeed(viewer.companySlug);
    if (!seed) return "no-access";
    const { log, caseIds, projectIds } = await loadLogFor(viewer.companyId, viewer, new Date(), seed);
    if (caseIds && !caseIds.includes(caseId)) return "no-access";
    const state = reduce(caseIds && projectIds ? seedForViewer(seed, caseIds, projectIds) : seed, log);
    const shareId = ideaShareId(state, caseId);
    if (shareId === undefined) return "no-access";
    if (!shareId) return "not-connected";
    const actor: Actor = { role: viewer.role as Actor["role"], userId: viewer.userId, me: meFor(viewer.userId, seed.seats), name: "", handle: null };
    const may = (type: string, payload: Record<string, unknown>) => mayAppend(actor, { type, target: caseId, payload }, state).ok;
    if (!may("case.revised", { body: "-" }) && !may("case.step.added", { stepKind: "own", title: "-" })) return "no-access";
    const connection = await getDb().connection.findFirst({ where: { companyId: viewer.companyId, userId: viewer.userId, provider: "m365" }, select: { scopes: true } });
    if (!connection) return "not-connected";
    if (!canWriteFiles(connection.scopes)) return "read-only";
    return { companyId: viewer.companyId, userId: viewer.userId, shareId };
  } catch (err) {
    console.warn("[files] idea upload check failed:", err instanceof Error ? err.name : "error");
    return "offline";
  }
}

/** May this person add files to the idea's folder at all? The page asks it before it shows "Add". */
export async function ideaUploadAccessAction(caseId: string): Promise<{ state: "ok" } | { state: Refusal }> {
  if (!parseInput(AccessInput, [caseId])) return { state: "no-access" };
  const writer = await writerFor(caseId);
  return typeof writer === "string" ? { state: writer } : { state: "ok" };
}

export async function ideaUploadSmallAction(caseId: string, path: string, form: FormData): Promise<UploadResult> {
  if (!parseInput(SmallInput, [caseId, path, form])) return { state: "no-access" };
  const name = safeName(String(form.get("name") ?? ""));
  const file = form.get("file");
  if (!name || !safePath(path) || !(file instanceof Blob) || file.size > SMALL_MAX) return { state: "no-access" };
  const writer = await writerFor(caseId);
  if (typeof writer === "string") return { state: writer };
  return uploadSmall(writer, writer.shareId, path, name, new Uint8Array(await file.arrayBuffer()));
}

export async function ideaStartUploadAction(caseId: string, path: string, name: string): Promise<SessionResult> {
  if (!parseInput(StartInput, [caseId, path, name])) return { state: "no-access" };
  const clean = safeName(name);
  if (!clean || !safePath(path)) return { state: "no-access" };
  const writer = await writerFor(caseId);
  if (typeof writer === "string") return { state: writer };
  return createSession(writer, writer.shareId, path, clean);
}

export async function ideaUploadChunkAction(caseId: string, form: FormData): Promise<ChunkResult> {
  if (!parseInput(ChunkInput, [caseId, form])) return { state: "no-access" };
  const uploadUrl = String(form.get("uploadUrl") ?? "");
  const start = Number(form.get("start"));
  const total = Number(form.get("total"));
  const chunk = form.get("chunk");
  if (!(chunk instanceof Blob) || chunk.size > CHUNK || !Number.isInteger(start) || !Number.isInteger(total) || start < 0) return { state: "no-access" };
  const writer = await writerFor(caseId);
  if (typeof writer === "string") return { state: writer };
  return putChunk(uploadUrl, start, new Uint8Array(await chunk.arrayBuffer()), total);
}

export async function ideaCancelUploadAction(caseId: string, uploadUrl: string): Promise<void> {
  if (!parseInput(CancelInput, [caseId, uploadUrl])) return;
  const writer = await writerFor(caseId);
  if (typeof writer !== "string") await cancelSession(uploadUrl);
}
