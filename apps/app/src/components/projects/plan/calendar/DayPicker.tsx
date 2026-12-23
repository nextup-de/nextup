"use client";
// The small menu that asks for a step's day, for whoever does not drag it.
import { useState } from "react";
import type { Cx } from "./QuickAdd";
import type { Schedule } from "./useSchedule";
import styles from "./Calendar.module.css";

type Props = { label: string; date: string; stepId: string; schedule: Schedule; c: Cx };

export function DayPicker({ label, date, stepId, schedule, c }: Props) {
  const [value, setValue] = useState(date);
  const onEscape = (e: React.KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    schedule.closeMenu();
  };
  return (
    <form
      className={styles.picker} aria-label={label} onKeyDown={onEscape}
      onSubmit={(e) => { e.preventDefault(); if (value) schedule.pickDate(stepId, value); }}
    >
      <label>{c("date")}<input className="nh-input" type="date" autoFocus required value={value} onChange={(e) => setValue(e.target.value)} /></label>
      <button type="submit" className="nh-btn nh-btn-primary nh-btn-sm">{c("move")}</button>
    </form>
  );
}
