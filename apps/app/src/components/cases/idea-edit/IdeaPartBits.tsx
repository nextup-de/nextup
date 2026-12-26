"use client";
// The small pieces the idea's parts share: a part's own Cancel and Save, its head while open, the label-and-text
// lines, and the fold that stays open while the part is edited.
import { Fragment } from "react";
import { useT } from "@/i18n/client";
import { Fold } from "@/components/ui/elements";
import type { Line } from "@/features/ideas/edits";
import type { IdeaEditor, Part } from "./useIdeaEditor";
import s from "./IdeaPage.module.css";

/** Cancel and Save for a part opened on its own; with Edit (all) the bar on top has them. */
export function OwnButtons({ ed, part }: { ed: IdeaEditor; part: Part }) {
  const t = useT();
  if (!ed.editing(part) || ed.all) return null;
  return (
    <span className={s.own}>
      <button type="button" className={s.cancel} onClick={ed.cancel}>{t("team.ideaEditCancel")}</button>
      <button type="button" className={s.save} onClick={ed.save} disabled={!ed.dirty}>{t("team.ideaEditSave")}</button>
    </span>
  );
}

/** Folded to one line unless the part is being edited (DESIGN_RULES §9): editing shows it open. */
export const FoldUnless = ({ editing, summary, meta, name, children }: { editing: boolean; summary: string; meta?: string; name: string; children: React.ReactNode }) =>
  editing ? <>{children}</> : <Fold summary={summary} meta={meta} name={name}>{children}</Fold>;
export const Lines = ({ lines }: { lines: Line[] }) => (
  <div className={s.tintLines}>{lines.map((l, i) => <Fragment key={i}><span className={s.tintLabel}>{l.label}</span><span className={s.tintText}>{l.text}</span></Fragment>)}</div>
);
export const Head = ({ label, children }: { label: string; children?: React.ReactNode }) => (
  <div className={s.head}><span className={s.dot} /><span className={s.headLabel}>{label}</span><span className={s.grow} />{children}</div>
);
