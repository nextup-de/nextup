"use client";
// One day of the Calendar: its number, the steps due on it, and the place where a dragged step can be dropped.
import type { ReactNode } from "react";
import type { CalendarCell } from "@/features/projects/calendar-view";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { DayPicker } from "./DayPicker";
import type { Cx } from "./QuickAdd";
import type { Schedule } from "./useSchedule";
import styles from "./Calendar.module.css";

type Props = {
  p: ReducedProject;
  cell: CalendarCell;
  dayName: string;
  canEdit: boolean;
  schedule: Schedule;
  c: Cx;
  onQuickAdd: () => void;
  onOpen: (stepId: string) => void;
  /** The quick add, when it is open on this day. */
  children?: ReactNode;
};

export function DayCell({ p, cell, dayName, canEdit, schedule, c, onQuickAdd, onOpen, children }: Props) {
  const t = useT();
  const canDrop = cell.day !== null && canEdit;
  const isOver = schedule.over === cell.date && canDrop;
  return (
    <div
      className={styles.cell} role="group" aria-label={t("projectPlan.calDayLabel", { date: dayName, count: cell.chips.length })}
      data-today={cell.today || undefined} data-out={!cell.inPeriod || undefined} data-over={isOver || undefined} data-off={cell.day === null || undefined}
      onDragOver={(e) => { if (schedule.dragged && canDrop) { e.preventDefault(); schedule.setOver(cell.date); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) schedule.setOver(null); }}
      onDrop={(e) => { e.preventDefault(); schedule.dropOn(cell.day); }}
    >
      <div className={styles.dayTop}>
        <span className={styles.dayNum}>{Number(cell.date.slice(8))}</span>
        {cell.today && <span className={styles.todayLabel}>{t("projectPlan.calToday")}</span>}
        {canDrop && <button type="button" className={styles.addDay} aria-label={c("addStepOn", { date: dayName })} onClick={onQuickAdd}>+</button>}
      </div>
      {isOver && <span className={styles.drop} role="status">{c("dropHint", { date: dayName })}</span>}
      {cell.chips.map((chip) => <StepChip
        key={chip.stepId} chip={chip} text={p.steps.find((s) => s.id === chip.stepId)?.text ?? chip.key} date={cell.date}
        {...{ canEdit, schedule, c }} onOpen={() => onOpen(chip.stepId)}
      />)}
      {children}
    </div>
  );
}

type ChipProps = Pick<Props, "canEdit" | "schedule" | "c"> & {
  chip: CalendarCell["chips"][number];
  /** The step's whole text; the chip shows a short one. */
  text: string;
  date: string;
  onOpen: () => void;
};

function StepChip({ chip, text, date, canEdit, schedule, c, onOpen }: ChipProps) {
  const isMenuOpen = schedule.isMenuOpen(chip.stepId, "chip");
  return (
    <div className={styles.chipRow}>
      <button
        type="button" className={styles.chip} data-late={chip.late || undefined} data-done={chip.done || undefined}
        aria-label={c("openStep", { step: text })} onClick={onOpen} draggable={canEdit} {...schedule.dragProps(chip.stepId)}
      >{chip.key} · {chip.title}</button>
      {canEdit && <button
        type="button" className={styles.more} aria-label={c("stepMenu", { step: chip.title })} aria-haspopup="menu" aria-expanded={isMenuOpen}
        onClick={() => schedule.toggleMenu(chip.stepId, "chip")}
      >⋯</button>}
      {isMenuOpen && <DayPicker label={c("moveToDay")} date={date} stepId={chip.stepId} schedule={schedule} c={c} />}
    </div>
  );
}
