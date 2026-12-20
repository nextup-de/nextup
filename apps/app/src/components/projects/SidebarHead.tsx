"use client";
// The open project's or idea's head in the Projects sidebar: its mark, title and where it stands.
import { useState } from "react";
import { useT } from "@/i18n/client";
import s from "./ProjectsSidebar.module.css";

/** The open project's or idea's title; a project also says where it stands (an idea's stage is its mark). `onRename`: a double-click edits the title. */
export function SidebarHead({ mark, title, status, note = null, onRename }: { mark: React.ReactNode; title: string; status?: string; note?: { text: string; tone: "late" | "move" } | null; onRename?: (title: string) => void }) {
  const t = useT();
  const [draft, setDraft] = useState<string | null>(null);
  const finish = (keep: boolean) => {
    if (keep && onRename && draft !== null && draft.trim() && draft.trim() !== title) onRename(draft.trim());
    setDraft(null);
  };
  return (
    <div className={s.head}>
      <span className={s.headSlot}>{mark}</span>
      <span className={s.headText}>
        {draft !== null ? (
          <textarea className={s.headInput} value={draft} rows={2} autoFocus aria-label={t("team.ideaEditTitle")} maxLength={200}
            onFocus={(e) => e.currentTarget.select()} onChange={(e) => setDraft(e.target.value)} onBlur={() => finish(true)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); finish(true); } if (e.key === "Escape") { e.preventDefault(); finish(false); } }} />
        ) : (
          <span className={s.headTitle} data-editable={onRename ? "true" : undefined} title={onRename ? t("team.ideaDoubleClick") : undefined}
            onDoubleClick={onRename ? () => setDraft(title) : undefined}>{title}</span>
        )}
        {status && (
          <span className={s.headMeta}>
            {status}
            {note && <><span className={s.dotSep} aria-hidden="true" /><span className={s.noteText} data-tone={note.tone}>{note.text}</span></>}
          </span>
        )}
      </span>
    </div>
  );
}
