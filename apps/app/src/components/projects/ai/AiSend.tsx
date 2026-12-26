"use client";
import { useT } from "@/i18n/client";
import s from "./ProjectAi.module.css";

/** The Send button of a NextUp AI chat. */
export function AiSend({ disabled, tabIndex }: { disabled: boolean; tabIndex?: number }) {
  const t = useT();
  return (
    <button type="submit" className={s.send} disabled={disabled} tabIndex={tabIndex} aria-label={t("projects.aiSend")} title={t("projects.aiSend")}>
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
