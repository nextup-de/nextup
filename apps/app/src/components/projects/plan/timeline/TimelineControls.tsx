"use client";
// Above the Timeline: back to today, what the steps are grouped by, how wide the grid is, and a new step.
import type { ReactNode } from "react";
import { TIMELINE_GROUPS, TIMELINE_SCALES, type TimelineGroupBy, type TimelineScale } from "@/features/projects/timeline-view";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import styles from "./Timeline.module.css";

const GROUP_LABEL = {
  milestone: "projectPlan.fieldMilestone", person: "projectPlan.timelineGroupPerson",
  status: "projectPlan.groupStatus", none: "projectPlan.timelineGroupNone",
} as const satisfies Record<TimelineGroupBy, MessageKey>;
const SCALE_LABEL = {
  weeks: "projectPlan.scaleWeeks", months: "projectPlan.scaleMonths", quarters: "projectPlan.scaleQuarters",
} as const satisfies Record<TimelineScale, MessageKey>;

type Props = {
  groupBy: TimelineGroupBy; onGroupBy: (next: TimelineGroupBy) => void;
  scale: TimelineScale; onScale: (next: TimelineScale) => void;
  onToday: () => void;
  /** The "add step" button, for whoever may add one. */
  children?: ReactNode;
};

export function TimelineControls({ groupBy, onGroupBy, scale, onScale, onToday, children }: Props) {
  const t = useT();
  return (
    <div className={styles.controls}>
      <button type="button" className={styles.control} onClick={onToday}>{t("projectPlan.calToday")}</button>
      <label className={styles.group}>{t("projectPlan.timelineGroupBy")}:
        <select className={styles.groupSelect} value={groupBy} onChange={(e) => onGroupBy(TIMELINE_GROUPS.find((g) => g === e.target.value) ?? "milestone")}>
          {TIMELINE_GROUPS.map((g) => <option key={g} value={g}>{t(GROUP_LABEL[g])}</option>)}
        </select>
      </label>
      <span className={styles.spacer} />
      <div className={styles.scale} role="radiogroup" aria-label={t("projectPlan.scaleLabel")}>
        {TIMELINE_SCALES.map((s) => (
          <button
            key={s} type="button" role="radio" aria-checked={scale === s} data-on={scale === s ? "true" : undefined}
            onClick={() => onScale(s)}
          >{t(SCALE_LABEL[s])}</button>
        ))}
      </div>
      {children}
    </div>
  );
}
