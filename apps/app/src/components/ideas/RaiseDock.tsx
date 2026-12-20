"use client";
// The raise page's dock under the chat (Raise.tsx): Publish with Keep editing beside it once the rail is done,
// else the composer, with the note that the idea was edited in the Idea view.
import type React from "react";
import type { ReactNode } from "react";
import { RaiseComposer } from "./RaiseComposer";
import { actionsOf } from "./RaiseMenu";
import { RaiseActions } from "./RaiseActions";
import { Icon } from "./raiseIcons";
import type { RaiseCtx } from "./useRaisePage";
import s from "./Raise.module.css";

type Props = {
  r: RaiseCtx; offerPublish: boolean; menu: ReactNode;
  onPublish: () => void; onKeepEditing: () => void; onLeave: (e: React.FocusEvent<HTMLDivElement>) => void;
  onSend: () => void; onAddFiles: (list: FileList | null) => void;
};

// Ready to go (the rail is done): the dock is Publish, with Keep editing beside it, instead of the field. Keep editing
// brings the field back until NextUp answers again. While NextUp finds the desk and the desk window is open, no dock.
export function RaiseDock({ r, offerPublish, menu, onPublish, onKeepEditing, onLeave, onSend, onAddFiles }: Props) {
  const { t, locale, edit, draft, preview, text, setText, chatField, ask, published, turns, sending, extras, myFiles, affected, menu: open, setMenu, showToast } = r;
  return offerPublish ? (
    <div className={s.dock}>
      <div className={`${s.dockBar} ${s.ready}`} role="group" aria-label={t("ideas.chatReady")}>
        <button type="button" className={s.readyGo} onClick={onPublish}><Icon name="up" size={13} width={2.4} />{t("ideas.chatPublish")}</button>
        <button type="button" className={s.readyEdit} onClick={onKeepEditing}>{t("ideas.chatKeepEditing")}</button>
      </div>
    </div>
  ) : (
    <div className={s.dock} onBlur={onLeave}>
      <div className={s.editedWrap}>
        {edit && (
          <div className={s.edited}>
            <div className={s.editedRow}>
              <Icon name="pencil" size={10.5} stroke="var(--nh-brand-ink)" width={2} />
              <span className={s.editedText}><b>{t("ideas.pageIdeaEdited")}</b> · {t("ideas.pageIdeaEditedNote")}</span>
              <button type="button" className={s.undo} onClick={() => draft && preview.edit(draft.id, null)}>{t("ideas.pageUndo")}</button>
            </div>
          </div>
        )}
      </div>
      <div className={s.dockBar}>
        <RaiseComposer value={text} onChange={setText} onSubmit={onSend} fieldRef={chatField} sendLabel={t("ideas.pageSend")}
          placeholder={ask ?? t(published ? "ideas.pageFollowUp" : turns.length ? "ideas.pageAnswer" : "ideas.pageDescribe")}
          canSend={!!text.trim() && !sending} chips={[]}
          actions={<RaiseActions rows={actionsOf(extras, myFiles.length, affected.length, locale)} open={open?.at === "add" ? open.view : null}
            onOpen={(v) => setMenu((m) => (m?.at === "add" && m.view === v ? null : { at: "add", view: v }))} menu={menu} onAddFiles={onAddFiles} compact />}
          onProblem={showToast} />
      </div>
    </div>
  );
}
