"use client";
// The Nextup AI in the chats (OverviewChats): coming soon, its message box shown but off.
import { useT } from "@/i18n/client";
import s from "./Overview.module.css";
import { Doc, Send } from "./chatIcons";

export function AiThread() {
  const t = useT();
  return (
    <div className={s.aiThread}>
      <div className={s.threadBody} />
      <div className={s.aiComposer}>
        <div className={s.composerBox} data-ai="true">
          <textarea className={s.aiInput} disabled tabIndex={-1} placeholder={t("team.chatsAiPh")} rows={2} aria-hidden="true" />
          <div className={s.inlineRow}>
            <span className={s.attach}><Doc />{t("team.chatsAttach")}</span>
            <span className={s.label} />
            <span className={s.sendDesk}><Send /></span>
          </div>
        </div>
      </div>
      <div className={s.aiSoon}>
        <span className={s.comingSoon}>{t("team.chatsComingSoon")}</span>
        <span className={s.soonText}>{t("team.chatsAiSoon")}</span>
      </div>
    </div>
  );
}
