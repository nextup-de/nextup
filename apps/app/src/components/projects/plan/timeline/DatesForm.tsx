"use client";
import { useState } from "react";
import { datesEdit, timelineRows, type DateEdit } from "@/features/projects/timeline-view";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import styles from "./Timeline.module.css";

/** 'Dates…': start and due as days from today, with the dates they fall on, so the edit works without a mouse (D6). */
export function DatesForm({ p, stepId, today, f, onApply, onCancel }: { p: ReducedProject; stepId: string; today: number; f: (d: number) => string; onApply: (id: string, change: DateEdit) => void; onCancel: () => void }) {
  const t = useT();
  const s = p.steps.find((st) => st.id === stepId);
  const bar = s ? timelineRows({ steps: [s], milestones: [] }, { groupBy: "none", scale: "weeks", day: today }).groups[0].rows[0].bar : null;
  const [start, setStart] = useState(String((s?.startDay ?? bar?.start ?? today) - today));
  const [due, setDue] = useState(String((s?.dueDay ?? bar?.end ?? today) - today));
  const [error, setError] = useState(false);
  if (!s) return null;
  const startDay = Number.isInteger(Number(start)) && start.trim() !== "" ? today + Number(start) : null;
  const dueDay = Number.isInteger(Number(due)) && due.trim() !== "" ? today + Number(due) : null;
  const submit = () => {
    const change = startDay !== null && dueDay !== null ? datesEdit(s, { start: startDay, due: dueDay }) : null;
    if (startDay === null || dueDay === null || dueDay < startDay) { setError(true); return; }
    if (change) onApply(stepId, change); else onCancel();
  };
  return <form className={styles.dates} aria-label={t("projectPlan.timelineDatesFor", { step: s.text })} onSubmit={(e) => { e.preventDefault(); submit(); }} onKeyDown={(e) => { if (e.key === "Escape") onCancel(); }}>
    <strong>{t("projectPlan.timelineDatesFor", { step: s.text })}</strong>
    <label>{t("projectPlan.timelineStart")} <input className="nh-input" type="number" step={1} autoFocus value={start} onChange={(e) => { setStart(e.target.value); setError(false); }} /> <span className={styles.muted}>{t("projectPlan.timelineDaysFromToday")}{startDay !== null ? ` · ${f(startDay)}` : ""}</span></label>
    <label>{t("projectPlan.fieldDue")} <input className="nh-input" type="number" step={1} value={due} onChange={(e) => { setDue(e.target.value); setError(false); }} /> <span className={styles.muted}>{t("projectPlan.timelineDaysFromToday")}{dueDay !== null ? ` · ${f(dueDay)}` : ""}</span></label>
    {error && <p role="alert" className={styles.error}>{t("projectPlan.timelineInvalid")}</p>}
    <div className={styles.actions}><button type="submit" className="nh-btn nh-btn-primary nh-btn-sm">{t("projectPlan.milestoneSave")}</button><button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" onClick={onCancel}>{t("projectPlan.quickAddCancel")}</button></div>
  </form>;
}
