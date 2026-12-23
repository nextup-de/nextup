"use client";
// The state of the "New page" dialog and what it sends: a page of picked tools, or one of the ready-made pages.
import { useEffect, useReducer, useRef, useState } from "react";
import { useShell, useWorkspace } from "@/components/workspace/contexts";
import { canCreate, preselect as initialState, wizard } from "@/features/projects/page-wizard";
import { addablePages, isJiraTool, pagesOf, SINGLE_KINDS } from "@/features/projects/pages";
import type { ProjectPage, ToolKind } from "@/features/projects/types";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import type { AddPageDialogProps } from "./AddPageDialog";
import { usePageActs } from "./usePageActs";

export type PageWizard = ReturnType<typeof usePageWizard>;

/** The message key of a tool's name, or of the line that describes it. */
export const toolKey = (kind: ToolKind, description = false) =>
  `projectPages.tool${kind[0].toUpperCase()}${kind.slice(1)}${description ? "Description" : ""}` as MessageKey;

export function usePageWizard({ p, onClose, onCreated, preselect, jira }: AddPageDialogProps) {
  const t = useT();
  const { flag } = useWorkspace();
  const { showToast } = useShell();
  const acts = usePageActs(p);
  const agent = flag("agent");
  const [state, dispatch] = useReducer(wizard, preselect, initialState);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The page once it is stored; an existing tool is then still to be moved onto it. */
  const [createdPage, setCreatedPage] = useState<string | null>(null);
  const pending = useRef(false);
  const moving = useRef(false);
  const newTools = useRef<{ kind: ToolKind; toolId: string }[]>([]);

  const start = () => { pending.current = true; setBusy(true); setError(null); };
  const stop = () => { pending.current = false; setBusy(false); };
  const notSaved = () => setError(t("projectPages.notSaved"));

  const create = async () => {
    if (pending.current || !canCreate(state)) return;
    start();
    if (createdPage) return; // Retry only the unfinished move, without creating another page.
    const tools = state.picks.filter((pick) => !pick.toolId).map(({ kind }) => ({ kind }));
    try {
      const result = await acts.create({ title: state.name.trim(), icon: state.icon, tools }, (id, made) => {
        newTools.current = made;
        setCreatedPage(id);
      });
      if (!result.ok) { setError(result.error); stop(); }
    } catch { notSaved(); stop(); }
  };

  // A ready-made page is added as it is, under its own id: no naming step.
  const addReady = async (page: ProjectPage) => {
    if (pending.current) return;
    start();
    try {
      const tools = page.tools.map(({ kind }) => ({ kind }));
      const result = await acts.create({ pageId: page.id, title: page.title, icon: page.icon, tools });
      if (!result.ok) { setError(result.error); return; }
      showToast(t("projectPages.pageCreated", { page: t(page.title as MessageKey) }));
      onCreated(page.id);
      onClose();
    } catch { notSaved(); }
    finally { stop(); }
  };

  // The next render includes the persisted page in the rights snapshot. Only then may a move name it.
  useEffect(() => {
    if (!busy || !createdPage || !p.pages?.some((page) => page.id === createdPage) || moving.current) return;
    moving.current = true;
    void (async () => {
      try {
        const current = state.picks.findIndex((pick) => pick.toolId);
        if (current >= 0) {
          const nextKind = state.picks[current + 1]?.kind;
          const before = newTools.current.find((tool) => tool.kind === nextKind)?.toolId ?? null;
          const result = await acts.moveTool(state.picks[current].toolId!, createdPage, before);
          if (!result.ok) { setError(result.error); return; }
        }
        showToast(t("projectPages.pageCreated", { page: state.name.trim() }));
        onCreated(createdPage);
        onClose();
      } catch { setError(t("projectPages.notSaved")); }
      finally { moving.current = false; pending.current = false; setBusy(false); }
    })();
  }, [busy, createdPage, p.pages, state.picks, state.name, acts, showToast, t, onCreated, onClose]);

  const pages = pagesOf(p, { agent });
  const removedOrMerged = [...p.removed.map((item) => item.page?.id), ...Object.values(p.merges).map((merge) => merge.from.id)];
  const gone = removedOrMerged.filter((id): id is string => !!id);
  return {
    state, dispatch, busy, error, create, addReady,
    /** The page is being stored: nothing in the dialog may change any more. */
    locked: busy || createdPage !== null,
    agent,
    /** The ready-made pages the project does not have; none when the dialog opened for one tool. */
    ready: preselect ? [] : addablePages(pages, gone, { agent }),
    /** The company's Jira project, when one is connected: only then do the tools say where their data lives. */
    jiraProject: jira?.projectKey ?? null,
    /** A picked Jira tool goes straight into a project that syncs. */
    syncsPicked: p.sync?.on === true && state.picks.some((pick) => isJiraTool(pick.kind)),
    /** The tool is there already and a project has room for only one. */
    isTaken: (kind: ToolKind) =>
      SINGLE_KINDS.includes(kind) && pages.some((page) => page.tools.some((tool) => tool.kind === kind && tool.id !== preselect?.toolId)),
    nameOf: (kind: ToolKind) => t(toolKey(kind)),
    /** Read when Escape is pressed, so it is the state of that moment. */
    isSending: () => pending.current,
  };
}
