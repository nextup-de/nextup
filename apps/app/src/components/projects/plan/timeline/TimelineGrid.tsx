"use client";
// The right side of the Timeline: the columns of days, today's line, and a bar per step under the span of its group.
import type { ReactNode, RefObject } from "react";
import { useWorkspace } from "@/components/workspace/contexts";
import type { TimelineGroup, TimelineView } from "@/features/projects/timeline-view";
import { useT } from "@/i18n/client";
import { useDayMap } from "../calendar/days";
import type { DayScale, Line, RowLine } from "./lines";
import styles from "./Timeline.module.css";

type Props = {
  view: TimelineView; lines: Line[]; days: DayScale; columnPx: number;
  scroller: RefObject<HTMLDivElement | null>;
  renderBar: (line: RowLine) => ReactNode;
};

export function TimelineGrid({ view, lines, days, columnPx, scroller, renderBar }: Props) {
  const { S, f } = useWorkspace();
  const t = useT();
  const map = useDayMap();
  const todayNumber = Number((map.dateOf(S.day) ?? "").slice(8)) || "";
  const isNow = (index: number) => view.columns[index].start <= S.day && S.day < (view.columns[index + 1]?.start ?? Infinity);
  return (
    <div className={styles.scroller} ref={scroller}>
      <div className={styles.grid} role="group" aria-label={t("projectPlan.timelineGrid")} style={{ width: view.columns.length * columnPx }}>
        <div className={styles.gridHead}>
          {view.columns.map((c, i) => (
            <span key={c.start} className={styles.colHead} data-now={isNow(i) || undefined} style={{ width: columnPx }}>{f(c.start)}</span>
          ))}
        </div>
        <span className={styles.today} style={{ left: days.left(S.day) }} aria-hidden="true"><span className={styles.todayBadge}>{todayNumber}</span></span>
        {lines.map((line) => line.kind === "group"
          ? <div key={line.group.id} className={styles.groupLane}><GroupSpan group={line.group} days={days} /></div>
          : <div key={line.step.id} className={styles.lane}>{renderBar(line)}</div>)}
      </div>
    </div>
  );
}

/** From the group's first day to its last, filled by the share of its steps that are done. */
function GroupSpan({ group: { rows, done, total }, days }: { group: TimelineGroup; days: DayScale }) {
  if (!rows.length) return null;
  const from = Math.min(...rows.map((r) => r.bar.start));
  const left = days.left(from);
  const width = days.width(from, Math.max(...rows.map((r) => r.bar.end)));
  return <>
    <span className={styles.groupTrack} style={{ left, width }} />
    <span className={styles.groupFill} style={{ left, width: width * (total ? done / total : 0) }} />
  </>;
}
