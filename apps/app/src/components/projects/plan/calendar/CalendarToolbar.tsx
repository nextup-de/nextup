"use client";
// Above the Calendar: which month or week it shows, and the button for the steps without a day.
import { shiftPeriod, type CalendarScale } from "@/features/projects/calendar-view";
import { INTL_LOCALE } from "@/i18n";
import { useLocale, useT } from "@/i18n/client";
import type { Cx } from "./QuickAdd";
import styles from "./Calendar.module.css";

type Props = {
  /** Any date in the month or week shown, and today's. */
  anchor: string; today: string; onAnchor: (date: string) => void;
  scale: CalendarScale; onScale: (scale: CalendarScale) => void;
  drawer: boolean; onDrawer: (open: boolean) => void;
  unscheduledCount: number;
  c: Cx;
};

export function CalendarToolbar({ anchor, today, onAnchor, scale, onScale, drawer, onDrawer, unscheduledCount, c }: Props) {
  const t = useT();
  const locale = useLocale();
  const move = (by: 1 | -1) => onAnchor(shiftPeriod(anchor, scale, by));
  const monthAndYear = new Intl.DateTimeFormat(INTL_LOCALE[locale], { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className={styles.toolbar}>
      <button type="button" className={styles.control} onClick={() => onAnchor(today)}>{t("projectPlan.calToday")}</button>
      <span className={styles.period}>
        <button type="button" className={styles.arrow} aria-label={t("projectPlan.calPrev")} onClick={() => move(-1)}>‹</button>
        <strong className={styles.title}>{monthAndYear.format(new Date(`${anchor}T12:00:00Z`))}</strong>
        <button type="button" className={styles.arrow} aria-label={t("projectPlan.calNext")} onClick={() => move(1)}>›</button>
      </span>
      <span className={styles.spacer} />
      <button type="button" className={styles.control} aria-expanded={drawer} onClick={() => onDrawer(!drawer)}>
        {c("notScheduled")}<span className={styles.count}>{unscheduledCount}</span>
      </button>
      <div role="group" aria-label={t("projectPlan.scaleLabel")} className={styles.segmented}>
        {(["month", "week"] as const).map((s) => (
          <button key={s} type="button" className={styles.segment} aria-pressed={scale === s} onClick={() => onScale(s)}>
            {t(s === "month" ? "projectPlan.calMonth" : "projectPlan.calWeek")}
          </button>
        ))}
      </div>
    </div>
  );
}
