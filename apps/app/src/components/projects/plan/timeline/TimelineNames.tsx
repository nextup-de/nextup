"use client";
// The left side of the Timeline: the groups and the steps by name, with the "Dates…" button for whoever may change them.
import { useWorkspace } from "@/components/workspace/contexts";
import type { TimelineGroup } from "@/features/projects/timeline-view";
import type { Step } from "@/features/projects/types";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import type { GroupLine, Line, RowLine } from "./lines";
import styles from "./Timeline.module.css";

const COLUMN_LABEL = {
  todo: "projectPlan.timelineTodo", doing: "projectPlan.timelineDoing",
  blocked: "projectPlan.timelineBlockedAfter", done: "projectPlan.timelineDone",
} as const satisfies Record<Step["column"], MessageKey>;

type Props = {
  lines: Line[];
  canEdit: (step: Step) => boolean;
  /** The step whose dates are open below the grid. */
  datesFor: string | null;
  onDates: (stepId: string | null) => void;
};

export function TimelineNames({ lines, canEdit, datesFor, onDates }: Props) {
  const t = useT();
  return (
    <div className={styles.left}>
      <div className={styles.leftHead}>{t("projectPlan.timelineStep")}</div>
      {lines.map((line) => line.kind === "group"
        ? <GroupName key={line.group.id} group={line.group} />
        : <StepName
            key={line.step.id} line={line} editable={canEdit(line.step)} open={datesFor === line.step.id}
            onToggle={() => onDates(datesFor === line.step.id ? null : line.step.id)}
          />)}
    </div>
  );
}

function GroupName({ group }: Pick<GroupLine, "group">) {
  const title = useGroupTitle(group);
  const t = useT();
  return (
    <div className={styles.groupRow}>
      <span className={styles.diamond} aria-hidden="true">◆</span>
      <strong>{title}</strong>
      <span className={styles.muted}>· {t("projectPlan.timelineDoneOf", { done: group.done, total: group.total })}</span>
    </div>
  );
}

function useGroupTitle(group: TimelineGroup): string {
  const { seed } = useWorkspace();
  const t = useT();
  if (group.by === "milestone") return group.title ?? t("projectPlan.timelineNoMilestone");
  if (group.by === "status") return group.column ? t(COLUMN_LABEL[group.column]) : "";
  if (!group.userId) return t("projectPlan.timelineNoOwner");
  return seed.seats.find((s) => s.userId === group.userId)?.label ?? group.userId;
}

function StepName({ line: { row }, editable, open, onToggle }: { line: RowLine; editable: boolean; open: boolean; onToggle: () => void }) {
  const t = useT();
  return (
    <div className={styles.stepRow} data-done={row.column === "done" ? "true" : undefined}>
      {row.key && <span className={styles.key}>{row.key}</span>}
      <span className={styles.stepText}>{row.text}</span>
      {editable && <button type="button" className={styles.datesButton} aria-expanded={open} onClick={onToggle}>{t("projectPlan.timelineDates")}</button>}
    </div>
  );
}
