"use client";
// What the two forms that link something from outside share (ToolLinkForm, JiraLinkForm): the choice of the step it
// belongs to, and the buttons.
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import styles from "./Projects.module.css";

/** The whole project ("") or one of its steps. */
export function LinkStepSelect({ p, value, onChange }: { p: ReducedProject; value: string; onChange: (stepId: string) => void }) {
  const t = useT();
  return (
    <select className={`nh-input nh-select ${styles.input} ${styles.grow}`} value={value} onChange={(e) => onChange(e.target.value)}
      aria-label={t("projects.forWhichStep")}>
      <option value="">{t("projects.wholeProject")}</option>
      {p.steps.map((s) => <option key={s.id} value={s.id}>{s.text}</option>)}
    </select>
  );
}

export function LinkFormActions({ submit, disabled, onCancel }: { submit: string; disabled: boolean; onCancel: () => void }) {
  const t = useT();
  return (
    <span className={styles.actionRow}>
      <button type="submit" className="nh-btn nh-btn-ghost nh-btn-sm" disabled={disabled}>{submit}</button>
      <button type="button" className={styles.quiet} onClick={onCancel}>{t("common.cancel")}</button>
    </span>
  );
}
