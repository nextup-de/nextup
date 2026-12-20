"use client";
// The Nextup AI in the chats (OverviewChats): coming soon, its message box shown but off.
import { useT } from "@/i18n/client";
import s from "./Overview.module.css";
import { Doc, Send } from "./chatIcons";

export function AiThread() {
  const t = useT();
  return (
    <div className={s.div103}>
      <div className={s.div79} />
      <div className={s.div106}>
        <div className={s.div91} data-ai="true">
          <textarea className={s.textarea5} disabled tabIndex={-1} placeholder={t("team.chatsAiPh")} rows={2} aria-hidden="true" />
          <div className={s.div2}>
            <span className={s.attach}><Doc />{t("team.chatsAttach")}</span>
            <span className={s.label} />
            <span className={s.sendDesk}><Send /></span>
          </div>
        </div>
      </div>
      <div className={s.div107}>
        <span className={s.comingSoon}>{t("team.chatsComingSoon")}</span>
        <span className={s.span15}>{t("team.chatsAiSoon")}</span>
      </div>
    </div>
  );
}
