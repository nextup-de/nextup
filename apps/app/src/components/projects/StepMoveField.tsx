"use client";
// Moving an opened step without dragging (keyboard, phone): one button per column; Blocked asks what blocks it first.
import { STEP_COLUMNS, type Step } from "@/features/projects/types";
import { columnLabel } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import type { StepDetailState } from "./useStepDetail";
import styles from "./Projects.module.css";

export function StepMoveField({ s, sd }: { s: Step; sd: StepDetailState }) {
  const t = useT();
  const locale = useLocale();
  const { why, setWhy, move } = sd;
  return (
    <div className={styles.sheetField}>
      <span className={styles.fieldLabel}>{t("projects.moveTo")}</span>
      <div className={styles.segment} role="group" aria-label={t("projects.moveTo")}>
        {STEP_COLUMNS.map((c) => (
          <button
            key={c} type="button" className={styles.segBtn} data-col={c} aria-pressed={s.column === c} disabled={s.column === c}
            onClick={() => (c === "blocked" ? setWhy("") : move(c))} aria-label={t("projects.moveStepTo", { text: s.text, column: columnLabel(c, locale) })}
          >
            {columnLabel(c, locale)}
          </button>
        ))}
      </div>
      {why !== null && (
        <form className={styles.whyForm} onSubmit={(e) => { e.preventDefault(); if (why.trim() && move("blocked", why.trim())) setWhy(null); }}>
          <input className={`nh-input ${styles.input}`} value={why} onChange={(e) => setWhy(e.target.value)} placeholder={t("projects.whatBlocks")} aria-label={t("projects.whatBlocks")} autoFocus />
          <span className={styles.actionRow}>
            <button type="submit" className="nh-btn nh-btn-primary nh-btn-sm" disabled={!why.trim()}>{t("projects.markBlocked")}</button>
            <button type="button" className={styles.quiet} onClick={() => setWhy(null)}>{t("common.cancel")}</button>
          </span>
        </form>
      )}
    </div>
  );
}
