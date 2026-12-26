// How a file is named in words: its size and its kind. The project's Files page and the idea's both show them.
import type { FileKind } from "@/features/files/items";
import type { MessageKey } from "@/i18n";

/** 240 KB, 1.2 MB: one decimal from a megabyte up; "—" for a folder. */
export function formatSize(bytes: number, isFolder = false): string {
  if (isFolder) return "—";
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} KB`;
  if (bytes < 1_000_000_000) return `${(bytes / 1_000_000).toFixed(1).replace(/\.0$/, "")} MB`;
  return `${(bytes / 1_000_000_000).toFixed(1).replace(/\.0$/, "")} GB`;
}

const KIND_KEY: Record<FileKind, MessageKey> = {
  sheet: "projectFiles.kindSheet", pdf: "projectFiles.kindPdf", doc: "projectFiles.kindDoc", slides: "projectFiles.kindSlides",
  image: "projectFiles.kindImage", folder: "projectFiles.kindFolder", other: "projectFiles.kindOther",
};
export const kindKey = (kind: FileKind): MessageKey => KIND_KEY[kind];
