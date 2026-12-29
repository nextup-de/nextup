"use client";
// Idea | AI on the dashboard's idea card (OverviewIdea), and beside it the editing controls: the raise card's in the
// projects frame, else Cancel and Save while editing, or the pencil.
import { useT } from "@/i18n/client";
import { EditControls, type IdeaEditor } from "@/components/cases/idea-edit/IdeaPage";
import s from "./Overview.module.css";
import type { OverviewIdeaProps } from "./OverviewIdea";
import type { IdeaDraft } from "./useIdeaDraft";

const Star = ({ size }: { size: number }) => (
  <svg className={s.sparkle} width={size} height={size} viewBox="0 0 24 24">
    <path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z" fill="var(--nh-brand)" />
  </svg>
);

export function IdeaModeBar({ p, ed, d }: { p: OverviewIdeaProps; ed: IdeaEditor; d: IdeaDraft }) {
  const t = useT();
  const { draft, dirty, save, cancel, startEdit } = d;
  // A press on either side of the slider flips it (the design toggles, whichever side you hit).
  const flip = () => p.onMode(p.mode === "idea" ? "ai" : "idea");
  const view = p.mode;
  return (
    <div className={s.modeRow}>
      <div className={s.modeSwitch} data-mode={p.mode} role="tablist" aria-label={t("team.ideaShow")}>
        <span className={s.modeThumb} />
        <button type="button" role="tab" aria-selected={p.mode === "idea"} className={s.setManual} onClick={flip}>{t("team.ideaTab")}</button>
        <button type="button" role="tab" aria-selected={p.mode === "ai"} className={s.setChat} onClick={flip}><Star size={11} />{t("team.ideaTabAi")}</button>
      </div>
      {p.page && view === "idea" && <EditControls ed={ed} nextVersion={p.page.nextVersion} />}
      {!p.page && draft && view === "idea" && (
        <div className={s.editButtons}>
          <button type="button" className={s.cancelEdit} onClick={cancel}>{t("team.ideaEditCancel")}</button>
          <button type="button" className={s.saveEdit} onClick={save} disabled={!dirty}>{t("team.ideaEditSave")}</button>
        </div>
      )}
      <div className={s.modeSide}>
        {!p.page && !draft && view === "idea" && p.edit && (
          <button type="button" className={s.startEdit} onClick={startEdit} title={t("team.ideaEdit")} aria-label={t("team.ideaEdit")}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z" /></svg>
          </button>
        )}
      </div>
    </div>
  );
}
