// The steps of an upload into a SharePoint folder, the same for a project's folder and an idea's: may this person upload, a small file in one
// go, or a session with its chunks. `writerFor` is the access check (./access.ts); EVERY step asks it again, every chunk included. A path or
// name that would leave the folder is refused before it. Never throws.
//
// NOT a "use server" module: the actions are server/actions/project-files-upload.ts and idea-files-upload.ts.
import { z } from "zod";
import type { FileRow } from "@/features/files/items";
import { safeName, safePath } from "@/features/files/upload";
import { parseInput, textForm } from "@/server/actions/input";
import { orWhenFailing, type Folder, type WriteRefusal } from "@/server/files/access";
import { CHUNK, SMALL_MAX, cancelSession, createSession, putChunk, uploadSmall } from "@/server/files/upload";

type Refusal = WriteRefusal | "offline";
export type AccessAnswer = { state: "ok" } | { state: Refusal };
export type UploadResult = { state: "ok"; row: FileRow } | { state: Refusal };
export type SessionResult = { state: "ok"; uploadUrl: string } | { state: Refusal };
export type ChunkResult = { state: "more"; next: number } | { state: "ok"; row: FileRow } | { state: Refusal };

// The file fields (`file`, `chunk`) are checked in the steps; here only that the text fields are text.
const AccessInput = z.tuple([z.string()]);
const SmallInput = z.tuple([z.string(), z.string(), textForm("name")]);
const StartInput = z.tuple([z.string(), z.string(), z.string()]);
const ChunkInput = z.tuple([z.string(), textForm("uploadUrl", "start", "total")]);
const CancelInput = z.tuple([z.string(), z.string()]);

export function uploadSteps(what: string, writerFor: (id: string) => Promise<Folder | WriteRefusal>) {
  const checked = (id: string) => orWhenFailing(what, "offline" as const, () => writerFor(id));
  return {
    /** May this person upload here at all? */
    async access(id: string): Promise<AccessAnswer> {
      if (!parseInput(AccessInput, [id])) return { state: "no-access" };
      const writer = await checked(id);
      return typeof writer === "string" ? { state: writer } : { state: "ok" };
    },

    /** A file of up to 800 KB in one PUT. `path` is the open folder below the shared one; `form` carries `file` and `name`. */
    async small(id: string, path: string, form: FormData): Promise<UploadResult> {
      if (!parseInput(SmallInput, [id, path, form])) return { state: "no-access" };
      const name = safeName(String(form.get("name") ?? ""));
      const file = form.get("file");
      if (!name || !safePath(path) || !(file instanceof Blob) || file.size > SMALL_MAX) return { state: "no-access" };
      const writer = await checked(id);
      if (typeof writer === "string") return { state: writer };
      return uploadSmall(writer, writer.shareId, path, name, new Uint8Array(await file.arrayBuffer()));
    },

    /** The upload session of a big file. The client then sends the chunks and cancels with the URL it got here. */
    async start(id: string, path: string, name: string): Promise<SessionResult> {
      if (!parseInput(StartInput, [id, path, name])) return { state: "no-access" };
      const clean = safeName(name);
      if (!clean || !safePath(path)) return { state: "no-access" };
      const writer = await checked(id);
      if (typeof writer === "string") return { state: writer };
      return createSession(writer, writer.shareId, path, clean);
    },

    /** One chunk of at most 640 KiB: `form` carries `uploadUrl`, `start`, `total` and `chunk`. */
    async chunk(id: string, form: FormData): Promise<ChunkResult> {
      if (!parseInput(ChunkInput, [id, form])) return { state: "no-access" };
      const uploadUrl = String(form.get("uploadUrl") ?? "");
      const start = Number(form.get("start"));
      const total = Number(form.get("total"));
      const chunk = form.get("chunk");
      if (!(chunk instanceof Blob) || chunk.size > CHUNK || !Number.isInteger(start) || !Number.isInteger(total) || start < 0) return { state: "no-access" };
      const writer = await checked(id);
      if (typeof writer === "string") return { state: writer };
      return putChunk(uploadUrl, start, new Uint8Array(await chunk.arrayBuffer()), total);
    },

    async cancel(id: string, uploadUrl: string): Promise<void> {
      if (!parseInput(CancelInput, [id, uploadUrl])) return;
      const writer = await checked(id);
      if (typeof writer !== "string") await cancelSession(uploadUrl);
    },
  };
}
