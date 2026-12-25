"use client";
// The sheet behind "Move the date" and "Pause": in how many days, why, save or cancel. Opened from the head's Manage menu.
import { useState } from "react";
import { useWorkspace } from "@/components/workspace/contexts";
import { useT } from "@/i18n/client";
import styles from "./Move.module.css";

export function DaysWhyForm({ title, testId, daysLabel, max, says, saveLabel, onSave, onClose }: {
  title: string; testId?: string; daysLabel: string; max?: number; saveLabel: string;
  /** The line under the number, once it names a day. */
  says: (date: string) => string;
  /** True when it was sent: the sheet closes. */
  onSave: (day: number, why: string) => boolean;
  onClose: () => void;
}) {
  const { S, f } = useWorkspace();
  const t = useT();
  const [inDays, setInDays] = useState("");
  const [whyText, setWhy] = useState("");

  const why = whyText.trim();
  const n = inDays.trim() === "" ? NaN : Math.floor(Number(inDays));
  const day = Number.isFinite(n) && n >= 1 && n <= (max ?? Infinity) ? S.day + n : null;

  return (
    <form
      className={styles.sheet} aria-label={title} data-testid={testId}
      onSubmit={(e) => { e.preventDefault(); if (day !== null && why && onSave(day, why)) onClose(); }}
    >
      <label className={styles.field}>
        <span className={styles.label}>{daysLabel}</span>
        <input className={`nh-input ${styles.input} ${styles.short}`} type="number" min={1} max={max} inputMode="numeric"
          value={inDays} onChange={(e) => setInDays(e.target.value)} autoFocus />
        {day !== null && <span className={styles.hint}>{says(f(day))}</span>}
      </label>
      <label className={styles.field}>
        <span className={styles.label}>{t("projectMove.whyLabel")}</span>
        <input className={`nh-input ${styles.input}`} value={whyText} onChange={(e) => setWhy(e.target.value)}
          placeholder={t("projectMove.whyPlaceholder")} maxLength={400} />
      </label>
      <span className={styles.row}>
        <button type="submit" className="nh-btn nh-btn-primary nh-btn-sm" disabled={day === null || !why}>{saveLabel}</button>
        <button type="button" className={styles.quiet} onClick={onClose}>{t("common.cancel")}</button>
      </span>
    </form>
  );
}
