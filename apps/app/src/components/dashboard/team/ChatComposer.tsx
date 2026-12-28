"use client";
// A conversation's message box in the chats (OverviewChats): the text, where it also goes, and send.
import { useT } from "@/i18n/client";
import s from "./Overview.module.css";
import { Send } from "./chatIcons";

type Props = { value: string; onChange: (text: string) => void; placeholder: string; label: string; onSend: () => void; live: boolean; picker?: React.ReactNode };

export function ChatComposer({ value, onChange, placeholder, label, onSend, live, picker }: Props) {
  const t = useT();
  return (
    <div className={s.composer}>
      <div className={s.composerBox}>
        <div className={s.composerRow}>
          <textarea className={s.messageInput} value={value} onChange={(e) => onChange(e.target.value)} rows={2} placeholder={placeholder} aria-label={label}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); onSend(); } }} />
        </div>
        <div className={s.inlineRow}>
          <span className={s.label} />
          {picker}
          <button type="button" className={s.sendDesk} data-live={live ? "true" : undefined} onClick={onSend} title={t("team.chatsSend")} aria-label={t("team.chatsSend")}><Send /></button>
        </div>
      </div>
    </div>
  );
}
