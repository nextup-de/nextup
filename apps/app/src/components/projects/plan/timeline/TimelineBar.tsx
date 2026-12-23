"use client";
// One step's bar on the Timeline. The bar itself moves both dates, its two handles one of them, a click opens the step.
import { useWorkspace } from "@/components/workspace/contexts";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import type { DayScale, RowLine } from "./lines";
import type { BarDrag } from "./useBarDrag";
import styles from "./Timeline.module.css";

type Props = { line: RowLine; days: DayScale; drag: BarDrag; editable: boolean; onOpen: () => void };

export function TimelineBar({ line: { row, step }, days, drag, editable, onOpen }: Props) {
  const { S, f } = useWorkspace();
  const t = useT();
  const bar = drag.barOf(step);
  const dragging = drag.stepId === step.id;
  const late = row.late && row.column !== "done";
  const after = useAfterText(step);
  const handle = (side: "start" | "end", label: MessageKey) => editable && (
    <span
      className={styles.handle} data-side={side} role="presentation" aria-label={t(label, { step: row.text })}
      onPointerDown={(e) => { e.stopPropagation(); drag.begin(e, step, side); }} onPointerMove={drag.move} onPointerUp={drag.end}
    />
  );
  return (
    <div
      className={styles.bar} data-tone={row.tone} data-dragging={dragging ? "true" : undefined}
      style={{ left: days.left(bar.start), width: days.width(bar.start, bar.end) }}
      onPointerDown={(e) => { if (e.target === e.currentTarget) drag.begin(e, step, "move"); }}
      onPointerMove={drag.move} onPointerUp={drag.end} onPointerCancel={drag.cancel}
    >
      {handle("start", "projectPlan.timelineDragStart")}
      <button type="button" className={styles.barOpen} aria-label={t("projectPlan.timelineOpenStep", { step: row.text })} onClick={onOpen}>
        {late ? t("projectPlan.timelineLateBy", { count: Math.max(1, S.day - (step.dueDay ?? S.day)) }) : ""}
      </button>
      {handle("end", "projectPlan.timelineDragEnd")}
      {after && <span className={styles.after} data-tone={row.tone}>{after}</span>}
      {dragging && <span className={styles.dragLabel} role="status">
        {t("projectPlan.timelineSpan", { from: f(bar.start), to: f(bar.end), days: bar.end - bar.start, was: row.bar.end - row.bar.start })}
      </span>}
    </div>
  );
}

/** What Paper writes after a bar: who a step waits on, or that it is blocked. */
function useAfterText({ column, waitingOn }: RowLine["step"]): string | null {
  const t = useT();
  if (column === "done") return null;
  const name = waitingOn?.name;
  if (column !== "blocked") return name ? t("projectPlan.timelineWaitingOn", { name }) : null;
  const blocked = t("projectPlan.timelineBlockedAfter");
  return name ? `${blocked} · ${name}` : blocked;
}
