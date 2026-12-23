"use client";
// Beside the Calendar: the open steps nobody gave a day, to drag onto one or to schedule by date.
import type { Step } from "@/features/projects/types";
import { stepKey } from "@/features/projects/list-view";
import { columnLabel } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import { DayPicker } from "./DayPicker";
import type { Cx } from "./QuickAdd";
import type { Schedule } from "./useSchedule";
import styles from "./Calendar.module.css";

type Props = {
  steps: Step[];
  today: string;
  canEdit: boolean;
  schedule: Schedule;
  c: Cx;
  /** The day a dragged step is over, by name; null when it is over none that can take it. */
  hoveredDay: string | null;
  onOpen: (stepId: string) => void;
  onClose: () => void;
};

export function UnscheduledDrawer({ steps, hoveredDay, onClose, ...row }: Props) {
  const { c } = row;
  const t = useT();
  return (
    <aside className={styles.drawer} aria-label={c("notScheduled")}>
      <div className={styles.drawerHead}>
        <h3>{c("notScheduled")} <span className={styles.drawerCount}>· {steps.length}</span></h3>
        <button type="button" className={styles.more} aria-label={t("projectPlan.drawerClose")} onClick={onClose}>×</button>
      </div>
      <p className={styles.hint}>{c("drawerHint")}</p>
      {steps.length === 0 && <p className={styles.hint}>{c("drawerEmpty")}</p>}
      <ul>{steps.map((step) => <DrawerRow key={step.id} step={step} {...row} />)}</ul>
      {hoveredDay !== null && <p className={styles.hint} role="status">{c("dropHint", { date: hoveredDay })}</p>}
    </aside>
  );
}

function DrawerRow({ step, today, canEdit, schedule, c, onOpen }: Pick<Props, "today" | "canEdit" | "schedule" | "c" | "onOpen"> & { step: Step }) {
  const t = useT();
  const locale = useLocale();
  const isMenuOpen = schedule.isMenuOpen(step.id, "drawer");
  return (
    <li className={styles.drawerRow}>
      <span className={styles.drawerStep} draggable={canEdit} {...schedule.dragProps(step.id)}>
        <button type="button" className={styles.card} aria-label={c("openStep", { step: step.text })} onClick={() => onOpen(step.id)}>
          <span className={styles.cardKey}>{stepKey(step)}</span>
          <span className={styles.cardTitle}>{step.text}</span>
          <span className={styles.cardMeta}>{step.owner ?? t("projectSteps.noOwner")} · {columnLabel(step.column, locale)}</span>
        </button>
      </span>
      {canEdit && <button
        type="button" className={styles.control} aria-haspopup="dialog" aria-expanded={isMenuOpen}
        onClick={() => schedule.toggleMenu(step.id, "drawer")}
      >{c("schedule")}</button>}
      {isMenuOpen && <DayPicker label={c("schedule")} date={today} stepId={step.id} schedule={schedule} c={c} />}
    </li>
  );
}
