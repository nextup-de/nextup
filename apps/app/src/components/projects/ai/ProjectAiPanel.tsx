"use client";
// The project's own AI chat column (ProjectAi), UI only: the suggestions, Attach and Send do nothing yet.
import { useT } from "@/i18n/client";
import { AiIntro } from "./AiIntro";
import { AiPanel } from "./AiPanel";
import { AiSend } from "./AiSend";
import s from "./ProjectAi.module.css";

/** The open chat column. */
export function ProjectAiPanel({ onClose }: { onClose: () => void }) {
  const t = useT();
  const acts = [t("projects.aiActUpdate"), t("projects.aiActChase"), t("projects.aiActFile")];

  return (
    <AiPanel testId="project-ai-panel" onClose={onClose}>
      <div className={s.body}>
        <AiIntro heading={t("projects.aiHeading")} lead={t("projects.aiLead")} />
        <ul className={s.acts}>
          {acts.map((a) => (
            <li key={a}><button type="button" className={s.act}>{a}</button></li>
          ))}
        </ul>
      </div>

      <form className={s.foot} onSubmit={(e) => e.preventDefault()}>
        <div className={s.composer}>
          <span className={s.soon}>{t("projects.aiSoon")}</span>
          <textarea tabIndex={-1} disabled className={s.input} rows={2} placeholder={t("projects.aiPlaceholder")} aria-label={t("projects.aiPlaceholder")} />
          <div className={s.tools}>
            <button type="button" className={s.attach} disabled tabIndex={-1}>
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M4 1.5h5l3.5 3.5v9.5H4z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
                <path d="M9 1.5V5h3.5M6 8.5h4M6 11h4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
              {t("projects.aiAttach")}
            </button>
            <AiSend disabled tabIndex={-1} />
          </div>
        </div>
      </form>
    </AiPanel>
  );
}
