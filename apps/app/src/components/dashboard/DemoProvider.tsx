"use client";
// The workspace as one object, for callers not yet moved to its five parts (components/workspace/contexts.ts). New code
// takes useWorkspace(), useViewer(), useAct(), useShell() or useDemoTools() from there.
import { useMemo } from "react";
import { useAct, useDemoTools, useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import type { Act, DemoTools, Shell, Viewer, Workspace } from "@/components/workspace/types";

export { useSearchText, useSheet, useShellState } from "@/components/workspace/contexts";

export type DemoContext = Workspace & Viewer & Shell & DemoTools & { act: Act };

export function useDemo(): DemoContext {
  const workspace = useWorkspace(), viewer = useViewer(), shell = useShell(), tools = useDemoTools(), act = useAct();
  // The same object until a part changes: callers use it in dependency lists.
  return useMemo(() => ({ ...workspace, ...viewer, ...shell, ...tools, act }), [workspace, viewer, shell, tools, act]);
}
