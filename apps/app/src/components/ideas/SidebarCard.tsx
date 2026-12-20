"use client";
// The open draft in the raise page's sidebar (RaiseSidebar.tsx): Idea / Analysis, what was added, save and discard. Props in, JSX out.
import { useState } from "react";
import { useT } from "@/i18n/client";
import { Icon, Solid } from "./raiseIcons";
import { SidebarList } from "./SidebarList";
import type { DraftCard } from "./RaiseSidebar";
import s from "./Raise.module.css";

export function SidebarCard({ c }: { c: DraftCard }) {
  const t = useT();
  const [sure, setSure] = useState(false); // "Remove from list" / "Discard draft" pressed once: the confirming button shows

  return (
    <div className={s.card}>
      <div className={s.cardAnchor}>{c.menu}</div>
      {/* One Publish, in the chat's dock (DESIGN_RULES §9); finding the desk is a window in the middle. Here only that it went out. */}
      {c.published ? <div className={s.publish} data-state="published"><Icon name="check" size={11.25} width={2.8} />{t("ideas.sidePublished")}</div> : null}

      <div className={s.halves}>
        {c.hasIdea && (
          <button type="button" className={s.half} data-on={c.ideaOn} onClick={c.onIdea}>
            <Icon name="idea" size={12} width={2} />{t("ideas.sideIdea")}{c.ideaEdited && <span className={s.dot} />}
          </button>
        )}
        <button type="button" className={s.half} data-on={c.aiOn} onClick={c.onAI}>
          <span className={s.sparkle} data-on={c.analysed}><Solid name="sparkle" size={10.5} /></span>{t("ideas.sideAnalysis")}
        </button>
      </div>

      <SidebarList label={t("ideas.sideActions")} icon="bolt" items={c.acts} />
      <SidebarList label={t("ideas.cardAttachments")} icon="file" items={c.files} />

      <div className={s.foot}>
        <button type="button" className={s.save} data-saved={c.saved} onClick={c.onSave}><Icon name="download" size={9} width={2.4} />{c.saveLabel}</button>
        {sure ? (
          // The second button: only this one takes the idea off the page.
          <span className={s.sure} role="group" aria-label={c.discardLabel + "?"}>
            <button type="button" className={s.discard} onClick={() => setSure(false)}>{t("ideas.sideKeep")}</button>
            <button type="button" className={s.discardYes} onClick={() => { setSure(false); c.onDiscard(); }}>{c.published ? t("ideas.sideYesRemove") : t("ideas.sideYesDiscard")}</button>
          </span>
        ) : (
          <button type="button" className={s.discard} onClick={() => setSure(true)}>{c.discardLabel}</button>
        )}
      </div>
    </div>
  );
}
