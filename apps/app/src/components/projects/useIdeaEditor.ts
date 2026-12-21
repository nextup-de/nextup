"use client";
// What is open and what is being written while an idea is edited: double-click a part to edit that one (its own
// Cancel and Save), or Edit for all (one bar). Escape closes everything.
import { useEffect, useState } from "react";
import type { MessageKey } from "@/i18n";
import { pageChanges, type IdeaContent, type Line, type PageChanges } from "@/features/ideas/edits";

export type Part = "title" | "description" | "affects" | "context" | "files";
const PARTS: Part[] = ["title", "description", "affects", "context", "files"];
export const PRESETS: MessageKey[] = ["ideas.cardPresetImpact", "ideas.cardPresetBlocked", "ideas.cardPresetTried", "ideas.cardPresetTrial", "ideas.cardPresetDeadline"];
export type DraftLine = Line & { custom?: boolean };

export type IdeaEditor = ReturnType<typeof useIdeaEditor>;

export function useIdeaEditor(c: IdeaContent, onSave: ((changes: PageChanges) => void) | null) {
  const [open, setOpen] = useState<Set<Part>>(new Set());
  const [all, setAll] = useState(false);
  const [draft, setDraft] = useState<IdeaContent & { lines: DraftLine[] }>(c);
  const editing = (k: Part) => open.has(k);
  const begin = (...ks: Part[]) => {
    if (!onSave) return;
    // Opening a part takes its text as it stands now; parts already open keep what is being written.
    const fresh = (k: Part): Partial<IdeaContent> => (k === "context" ? { context: c.context, lines: c.lines } : ({ [k]: c[k] } as Partial<IdeaContent>));
    setDraft((d) => ({ ...(open.size ? d : c), ...Object.assign({}, ...ks.filter((k) => !open.has(k)).map(fresh)) }));
    setOpen((o) => new Set([...o, ...ks]));
  };
  const editAll = () => { setAll(true); begin(...PARTS); };
  const cancel = () => { setOpen(new Set()); setAll(false); };
  const changes = pageChanges(c, {
    ...(editing("title") ? { title: draft.title } : {}), ...(editing("description") ? { description: draft.description } : {}),
    ...(editing("affects") ? { affects: draft.affects } : {}), ...(editing("context") ? { context: draft.context, lines: draft.lines } : {}),
    ...(editing("files") ? { files: draft.files } : {}),
  });
  const dirty = Object.keys(changes).length > 0;
  const save = () => { if (onSave && dirty) onSave(changes); cancel(); };
  useEffect(() => {
    if (!open.size) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(new Set()); setAll(false); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open.size]);
  return { can: !!onSave, open, all, draft, setDraft, editing, begin, editAll, cancel, save, dirty, content: c };
}
