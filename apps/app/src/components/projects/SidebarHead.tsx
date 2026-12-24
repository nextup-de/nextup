// The open project's head in the Projects sidebar: its mark, title and where it stands.
import s from "./ProjectsSidebar.module.css";

type Note = { text: string; tone: "late" | "move" };

export function SidebarHead({ mark, title, status, note = null }: { mark: React.ReactNode; title: string; status?: string; note?: Note | null }) {
  return (
    <div className={s.head}>
      <span className={s.headSlot}>{mark}</span>
      <span className={s.headText}>
        <span className={s.headTitle}>{title}</span>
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
