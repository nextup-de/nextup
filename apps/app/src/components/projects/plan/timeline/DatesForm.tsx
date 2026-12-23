"use client";
import { useState } from "react";
import { barOf, datesEdit, type DateEdit } from "@/features/projects/timeline-view";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import styles from "./Timeline.module.css";

type Props = {
  p: ReducedProject; stepId: string; today: number; f: (d: number) => string;
  onApply: (id: string, change: DateEdit) => void; onCancel: () => void;
};

/** A whole number of days from today as a day number; null while the field holds no such number. */
const dayFrom = (today: number, text: string): number | null =>
  text.trim() !== "" && Number.isInteger(Number(text)) ? today + Number(text) : null;

/** 'Dates…': start and due as days from today, with the dates they fall on, so the edit works without a mouse. */
export function DatesForm({ p, stepId, today, f, onApply, onCancel }: Props) {
  const t = useT();
  const s = p.steps.find((st) => st.id === stepId);
  const bar = s ? barOf(s) : null;
  const [start, setStart] = useState(String((s?.startDay ?? bar?.start ?? today) - today));
  const [due, setDue] = useState(String((s?.dueDay ?? bar?.end ?? today) - today));
  const [error, setError] = useState(false);
  if (!s) return null;
  const startDay = dayFrom(today, start);
  const dueDay = dayFrom(today, due);
  const submit = () => {
    if (startDay === null || dueDay === null || dueDay < startDay) { setError(true); return; }
    const change = datesEdit(s, { start: startDay, due: dueDay });
    if (change) onApply(stepId, change); else onCancel();
  };
  const dateText = (day: number | null) => (day === null ? null : f(day));
  const title = t("projectPlan.timelineDatesFor", { step: s.text });
  return (
    <form
      className={styles.dates} aria-label={title} onSubmit={(e) => { e.preventDefault(); submit(); }}
      onKeyDown={(e) => { if (e.key === "Escape") onCancel(); }}
    >
      <strong>{title}</strong>
      <DayField autoFocus label={t("projectPlan.timelineStart")} value={start} date={dateText(startDay)} onChange={(v) => { setStart(v); setError(false); }} />
      <DayField label={t("projectPlan.fieldDue")} value={due} date={dateText(dueDay)} onChange={(v) => { setDue(v); setError(false); }} />
      {error && <p role="alert" className={styles.error}>{t("projectPlan.timelineInvalid")}</p>}
      <div className={styles.actions}>
        <button type="submit" className="nh-btn nh-btn-primary nh-btn-sm">{t("projectPlan.milestoneSave")}</button>
        <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" onClick={onCancel}>{t("projectPlan.quickAddCancel")}</button>
      </div>
    </form>
  );
}

type DayFieldProps = { label: string; value: string; date: string | null; autoFocus?: boolean; onChange: (value: string) => void };

function DayField({ label, value, date, autoFocus, onChange }: DayFieldProps) {
  const t = useT();
  return (
    <label>
      {label}{" "}
      <input className="nh-input" type="number" step={1} autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)} />{" "}
      <span className={styles.muted}>{t("projectPlan.timelineDaysFromToday")}{date !== null ? ` · ${date}` : ""}</span>
    </label>
  );
}
