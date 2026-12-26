// What uploading needs on the client and the server: the rules for names and paths, the queue the page shows,
// and one runner that moves a file through the step functions it is given. Pure but for the queue's own state.
import { SMALL } from "./upload-limits";

export type UploadState = "waiting" | "uploading" | "done" | "failed" | "cancelled";
export type UploadItem = { id: number; name: string; path: string; size: number; sent: number; state: UploadState; error: string | null };

/** The window event the page header's '+ Upload' sends; the upload menu listens for it. */
export const FILES_UPLOAD_EVENT = "nextup:files-upload";

const ILLEGAL = /["*:<>?/\\|\u0000-\u001f]/g;
/** A file name SharePoint takes: no path separators, no illegal characters, not empty, at most 200 characters. */
export function safeName(name: string): string | null {
  const clean = name.replace(ILLEGAL, "_").trim().replace(/[. ]+$/, "").slice(0, 200);
  return clean && clean !== "." && clean !== ".." ? clean : null;
}
/** A folder path below the project's folder: plain segments only. The empty path is the folder itself. */
export function safePath(path: string): boolean {
  return typeof path === "string" && path.length <= 400 && !/[\\\u0000-\u001f]/.test(path) && path.split("/").every((s) => s !== ".." && s !== ".");
}
/** The folder part and the name of a file picked with 'Upload a folder' (webkitRelativePath "dir/sub/a.pdf"). */
export function splitRelative(base: string, relative: string, fallback: string): { path: string; name: string } | null {
  const parts = (relative || fallback).split("/").filter(Boolean);
  const name = safeName(parts.pop() ?? "");
  const dirs = parts.map(safeName);
  if (!name || dirs.some((d) => d === null)) return null;
  return { path: [base, ...dirs].filter(Boolean).join("/"), name };
}
export const isSmall = (size: number) => size <= SMALL;

/** The queue of the page: a small external store, so the menu, the drop zone and the progress rows share it. */
export function createUploadQueue() {
  let items: UploadItem[] = [];
  let next = 1;
  const listeners = new Set<() => void>();
  const emit = () => { items = [...items]; listeners.forEach((fn) => fn()); };
  return {
    subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
    snapshot: () => items,
    add(entry: { name: string; path: string; size: number }): number {
      const id = next++;
      items.push({ id, ...entry, sent: 0, state: "waiting", error: null });
      emit();
      return id;
    },
    update(id: number, patch: Partial<Pick<UploadItem, "sent" | "state" | "error">>) {
      const item = items.find((i) => i.id === id);
      if (item) { Object.assign(item, patch); emit(); }
    },
    clearFinished() { items = items.filter((i) => i.state === "waiting" || i.state === "uploading"); emit(); },
  };
}
export const uploadQueue = createUploadQueue();
export type UploadQueue = ReturnType<typeof createUploadQueue>;

export type UploadSteps = {
  small: (path: string, name: string, file: Blob) => Promise<{ state: string }>;
  start: (path: string, name: string) => Promise<{ state: string; uploadUrl?: string }>;
  chunk: (uploadUrl: string, start: number, total: number, chunk: Blob) => Promise<{ state: string; next?: number }>;
  cancel: (uploadUrl: string) => Promise<void>;
  /** The chunk size the server takes; a multiple of 320 KiB. */
  chunkSize: number;
};

/** Moves one queued file through the steps; the queue shows its progress; `cancelled()` is asked between chunks. Never throws. */
export async function runUpload(queue: UploadQueue, id: number, file: Blob, steps: UploadSteps, cancelled: () => boolean): Promise<UploadState> {
  const item = queue.snapshot().find((i) => i.id === id);
  if (!item) return "failed";
  const finish = (state: UploadState, error: string | null = null) => { queue.update(id, { state, error }); return state; };
  try {
    queue.update(id, { state: "uploading" });
    if (isSmall(file.size)) {
      const answer = await steps.small(item.path, item.name, file);
      if (answer.state === "ok") { queue.update(id, { sent: file.size }); return finish("done"); }
      return finish("failed", answer.state);
    }
    const session = await steps.start(item.path, item.name);
    if (session.state !== "ok" || !session.uploadUrl) return finish("failed", session.state);
    for (let start = 0; start < file.size; start += steps.chunkSize) {
      if (cancelled()) { await steps.cancel(session.uploadUrl); return finish("cancelled"); }
      const end = Math.min(start + steps.chunkSize, file.size);
      const answer = await steps.chunk(session.uploadUrl, start, file.size, file.slice(start, end));
      if (answer.state === "ok") { queue.update(id, { sent: file.size }); return finish("done"); }
      if (answer.state !== "more") { await steps.cancel(session.uploadUrl); return finish("failed", answer.state); }
      queue.update(id, { sent: end });
    }
    return finish("failed", "offline");
  } catch {
    return finish("failed", "offline");
  }
}
