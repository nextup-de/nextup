"use client";
// The five parts of the workspace, each with a context and a hook of its own, so a screen names what it needs and
// renders only when that part changes. WorkspaceProvider.tsx fills them.
import { createContext, useContext, useMemo, type Context } from "react";
import type { Act, DemoTools, Look, Sheet, Shell, ShellState, Viewer, Workspace } from "./types";

export const WorkspaceCtx = createContext<Workspace | null>(null);
export const ViewerCtx = createContext<Viewer | null>(null);
export const ActCtx = createContext<Act | null>(null);
export const ShellActsCtx = createContext<Shell | null>(null);
export const DemoToolsCtx = createContext<DemoTools | null>(null);
export const ShellStateCtx = createContext<ShellState>({ pop: null, sheetOpen: false, toast: null, dev: false });
export const SheetCtx = createContext<Sheet | null>(null);
export const SearchCtx = createContext("");

function usePart<T>(ctx: Context<T | null>, hook: string): T {
  const part = useContext(ctx);
  if (!part) throw new Error(`${hook}() outside <WorkspaceProvider>`);
  return part;
}

/** The company, its data and what is derived from its log. */
export const useWorkspace = (): Workspace => usePart(WorkspaceCtx, "useWorkspace");
/** Who is looking and acting. */
export const useViewer = (): Viewer => usePart(ViewerCtx, "useViewer");
/** Both together, for the readers in dashboard/derive.ts and the like; the same object until one of the two changes. */
export function useLook(): Look {
  const workspace = useWorkspace(), viewer = useViewer();
  return useMemo(() => ({ ...workspace, ...viewer }), [workspace, viewer]);
}
/** The only way a screen changes domain state: each act appends one event as the viewer. */
export const useAct = (): Act => usePart(ActCtx, "useAct");
/** Toast, sheet, popovers, search: the actions, not their state. */
export const useShell = (): Shell => usePart(ShellActsCtx, "useShell");
/** The dev panel's switches (demo companies only). */
export const useDemoTools = (): DemoTools => usePart(DemoToolsCtx, "useDemoTools");

/** The open popover, whether the input sheet is open, the toast, the dev panel. */
export const useShellState = (): ShellState => useContext(ShellStateCtx);
/** The open input sheet with its text; null when none is open. */
export const useSheet = (): Sheet | null => useContext(SheetCtx);
/** The text in the shell's search box. */
export const useSearchText = (): string => useContext(SearchCtx);
