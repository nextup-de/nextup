"use client";
// Editing an open idea the raise card's way (Paper "Idea · editing", P1-P3), inside the Overview's idea
// view (team/OverviewIdea). useIdeaEditor holds what is open and what is being written: double-click a
// part to edit that one (its own Cancel and Save), or Edit for all (one bar). IdeaSections draws the
// parts of the raise card in its order - Description, Affects, Context with the author's lines,
// Attachments - and Who last: set by the routing map and read only, with the system's lines. Nothing
// changes on hover; a double-click opens a part. Props in, JSX out; DashboardView saves.
import { useT } from "@/i18n/client";
import { dbl, focusEnd } from "./ideaEditing";
import { Pencil } from "./ideaIcons";
import { OwnButtons } from "./IdeaPartBits";
import type { Line } from "@/features/ideas/edits";
import type { IdeaEditor } from "./useIdeaEditor";
import s from "./IdeaPage.module.css";

export { useIdeaEditor, type IdeaEditor } from "./useIdeaEditor";
export { IdeaSections } from "./IdeaSections";

/** Who: from the routing map, read only. `lines`: what the system knows (routed as, estimated worth, owner on the map, ...). */
export type IdeaWho = { raisedBy: string; team: string | null; routing: { name: string; role: string; why: string }[]; lines: Line[] };

/** The title in the head card: the title, or its field once double-clicked (Enter saves). */
export function IdeaTitle({ ed, className }: { ed: IdeaEditor; className: string }) {
  const t = useT();
  if (!ed.editing("title")) return <h1 className={className} {...dbl(ed, "title", t("team.ideaDoubleClick"))}>{ed.content.title}</h1>;
  return (
    <div className={s.fieldWrap}>
      <textarea className={s.titleField} rows={1} value={ed.draft.title} ref={focusEnd} maxLength={200} aria-label={t("ideas.cardTitle")} placeholder={t("ideas.cardTitlePlaceholder")}
        onChange={(e) => ed.setDraft({ ...ed.draft, title: e.target.value })}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (!ed.all) ed.save(); } }} />
      <OwnButtons ed={ed} part="title" />
    </div>
  );
}

/** Next to Idea | AI: Edit, or while everything is open, the bar with Cancel and Save. */
export function EditControls({ ed, nextVersion }: { ed: IdeaEditor; nextVersion: number }) {
  const t = useT();
  if (!ed.can) return null;
  if (ed.all) {
    return (
      <span className={s.bar}>
        <span className={s.barNote}>{t("team.ideaEditingNote", { n: nextVersion })}</span>
        <button type="button" className={s.cancel} onClick={ed.cancel}>{t("team.ideaEditCancel")}</button>
        <button type="button" className={s.save} onClick={ed.save} disabled={!ed.dirty}>{t("team.ideaEditSave")}</button>
      </span>
    );
  }
  return <button type="button" className={s.editBtn} onClick={ed.editAll}><Pencil />{t("team.ideaEditButton")}</button>;
}
