"use client";
import { useT } from "@/i18n/client";
import s from "./ProjectAi.module.css";

/** The frame of a NextUp AI chat column, on a project and on an idea: its title and the way to close it (the button, or Escape). */
export function AiPanel({ testId, onClose, children }: { testId: string; onClose: () => void; children: React.ReactNode }) {
  const t = useT();
  return (
    <section className={s.panel} aria-label={t("projects.aiTitle")} data-testid={testId}
      onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <header className={s.head}>
        <span className={s.logo} aria-hidden="true" />
        <h2 className={s.title}>{t("projects.aiTitle")}</h2>
        <button type="button" className={s.close} onClick={onClose} title={t("projects.aiClose")} aria-label={t("projects.aiClose")}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      </header>
      {children}
    </section>
  );
}
