"use client";
// Editing the idea card without the projects frame (OverviewIdea): the sections being written - one by double-click,
// all by the pencil or by "Edit the idea" in the raiser's box - and saving them as one change.
import { EDIT_IDEA_EVENT } from "@/features/cases/raiser-box";
import { useEffect, useEffectEvent, useState } from "react";
import { changesOf, type IdeaChanges } from "@/features/ideas/edits";
import type { IdeaEditor } from "@/components/cases/idea-edit/IdeaPage";
import type { OverviewIdeaProps } from "./OverviewIdea";

export function useIdeaDraft(p: OverviewIdeaProps, affects: string[], ed: IdeaEditor) {
  const { brief } = p;
  // Editing: the sections being written (a missing key is not being edited) - one by double-click, all by the pencil.
  const [draft, setDraft] = useState<IdeaChanges | null>(null);
  const [adding, setAdding] = useState(""); // a team or person being added to Affects
  const startOf = (k: keyof IdeaChanges): IdeaChanges => ({
    title: { title: p.title }, body: { body: brief.description }, affects: { affects }, context: { context: brief.context ?? "" },
    prompts: { prompts: Object.fromEntries(brief.prompts.map((pr) => [pr.label, pr.text])) },
  })[k];
  const editing = (k: keyof IdeaChanges) => !!draft && draft[k] !== undefined;
  const open = (...ks: (keyof IdeaChanges)[]) => { if (!p.edit || p.mode !== "idea") return; setDraft(Object.assign({}, draft, ...ks.filter((k) => !editing(k)).map(startOf))); };
  const startEdit = () => open("title", "body", "affects", "context", "prompts");
  const changes = draft ? changesOf(brief, p.title, draft) : {};
  const dirty = Object.keys(changes).length > 0;
  const save = () => { if (p.edit && dirty) p.edit.onSave(changes); setDraft(null); setAdding(""); };
  const cancel = () => { setDraft(null); setAdding(""); };
  const keys = (e: React.KeyboardEvent, enterSaves: boolean) => {
    if (e.key === "Escape") { e.preventDefault(); cancel(); }
    if (e.key === "Enter" && (enterSaves || e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); }
  };
  // "Edit the idea" in the raiser's box (components/cases/RaiserStatus) opens this card's editing, on the Idea side.
  const editFromBox = useEffectEvent(() => {
    if (p.mode !== "idea") p.onMode("idea");
    if (p.page) ed.editAll(); else setDraft(Object.assign({}, ...(["title", "body", "affects", "context", "prompts"] as const).map(startOf)));
  });
  useEffect(() => {
    if (!p.edit && !p.page?.onSave) return;
    const on = (e: Event) => { if ((e as CustomEvent<string>).detail === p.id) editFromBox(); };
    window.addEventListener(EDIT_IDEA_EVENT, on);
    return () => window.removeEventListener(EDIT_IDEA_EVENT, on);
  }, [p.id, p.edit, p.page?.onSave]);
  return { draft, setDraft, adding, setAdding, editing, open, startEdit, dirty, save, cancel, keys };
}

export type IdeaDraft = ReturnType<typeof useIdeaDraft>;
