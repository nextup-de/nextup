"use client";
import { useMemo } from "react";
import { useWorkspace } from "@/components/workspace/contexts";
import type { SampleFiles } from "@/components/workspace/samples";
import { isSampleId } from "@/lib/utils/sample-id";
import type { VersionsAnswer } from "@/features/files/items";
import { fileVersionsAction, projectFolderAction } from "@/server/actions/project-files";
import type { FilesLoad } from "./types";

export type FilesSource = {
  /** The demo tree in this browser, when the files are that: nothing is asked of the server. Null for a real folder. */
  demo: SampleFiles | null;
  list: FilesLoad;
  versions: (itemId: string) => Promise<VersionsAnswer>;
};

/**
 * Where a project's files are read. The static demo has no server behind it; and with a session, a project of the sample data
 * lives in this browser only (lib/utils/sample-id.ts), so the server would answer no-access for a project it has never seen.
 * Both read the demo tree. Every other project reads its SharePoint folder through the server, as the person who looks.
 */
export function useFilesSource(projectId: string): FilesSource {
  const { serverMode, samples } = useWorkspace();
  const demo = !serverMode || isSampleId(projectId) ? samples?.files ?? null : null;
  return useMemo<FilesSource>(() => (demo
    ? { demo, list: (path) => Promise.resolve(demo.list(path)), versions: (itemId) => Promise.resolve(demo.versions(itemId)) }
    : { demo, list: (path, next) => projectFolderAction(projectId, path, next), versions: (itemId) => fileVersionsAction(projectId, itemId) }), [demo, projectId]);
}
