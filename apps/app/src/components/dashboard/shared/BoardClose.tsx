"use client";
import { useT } from "@/i18n/client";
import s from "./DashboardBoard.module.css";

/** The × of the Dashboard's overlays. */
export function BoardClose({ onClose }: { onClose: () => void }) {
  const t = useT();
  return (
    <button type="button" className={s.close} onClick={onClose} title={t("common.close")} aria-label={t("common.close")}>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
    </button>
  );
}
