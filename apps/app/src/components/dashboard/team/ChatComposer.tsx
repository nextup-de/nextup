"use client";
// A conversation's message box in the chats (OverviewChats): the text, where it also goes, and send.
import { useT } from "@/i18n/client";
import s from "./Overview.module.css";
import { Send } from "./chatIcons";

type Props = { value: string; onChange: (text: string) => void; placeholder: string; label: string; onSend: () => void; live: boolean; picker?: React.ReactNode };

export function ChatComposer({ value, onChange, placeholder, label, onSend, live, picker }: Props) {
  const t = useT();
  return (
    <div className={s.div88}>
      <div className={s.div91}>
        <div className={s.div92}>
          <textarea className={s.textarea4} value={value} onChange={(e) => onChange(e.target.value)} rows={2} placeholder={placeholder} aria-label={label}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSend(); } }} />
        </div>
        <div className={s.div2}>
          <span className={s.label} />
          {picker}
          <button type="button" className={s.sendDesk} data-live={live ? "true" : undefined} onClick={onSend} title={t("team.chatsSend")} aria-label={t("team.chatsSend")}><Send /></button>
        </div>
      </div>
    </div>
  );
}
