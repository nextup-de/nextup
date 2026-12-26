"use client";
// One column of a lane on the Board: its cards, the line where a dragged card would land, and the row to add a step.
import type { ReactNode } from "react";
import type { BoardLane, BoardTarget } from "@/features/projects/board-view";
import type { ReducedProject, Step, StepColumn } from "@/features/projects/types";
import { columnLabel, type JiraRow } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import type { Person } from "@/components/workspace/viewer";
import type { useRights } from "../../parts";
import { BoardCard } from "./BoardCard";
import { Composer } from "./Composer";
import type { BoardDrag } from "./useBoardDrag";
import styles from "./Board.module.css";

const PLUS_ICON = (
  <svg
    width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false"
    fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"
  >
    <path d="M12 5v14M5 12h14" />
  </svg>
);

/** What every column and card of the Board reads. The Board makes it once: asking the rights is too dear to do per card. */
export type BoardShared = {
  p: ReducedProject;
  jira: JiraRow;
  team: Person[];
  rights: ReturnType<typeof useRights>;
  drag: BoardDrag;
  byPerson: boolean;
  nameOf: (userId: string | null) => string | null;
  takeStep: (stepId: string) => void;
  onOpen: (stepId: string) => void;
};

type Props = {
  board: BoardShared;
  lane: BoardLane;
  column: StepColumn;
  /** The composer is open in this column. */
  adding: boolean;
  onAdding: (open: boolean) => void;
  /** Under the cards: the button that brings back older Done cards. */
  children?: ReactNode;
};

/** How many steps a column holds, without the dropped ones; nothing when there are none. */
export function StepCount({ steps }: { steps: readonly Step[] }) {
  const count = steps.filter((s) => !s.dropped).length;
  return count > 0 && <span className={styles.count}>{count}</span>;
}

export function BoardColumn({ board, lane, column, adding, onAdding, children }: Props) {
  const t = useT();
  const locale = useLocale();
  const { p, jira, team, rights, drag, byPerson } = board;
  const steps = lane.columns[column];
  const target: BoardTarget = { column, ...(byPerson ? { ownerUserId: lane.ownerUserId } : {}), before: null };
  const canDrop = drag.canDropOn(target);
  const isOver = drag.spot?.column === column && drag.spot?.ownerUserId === target.ownerUserId;
  const dropLine = (before: string | null) => (isOver && canDrop && drag.spot?.before === before ? <div className={styles.dropLine} /> : null);

  const overColumn = (e: React.DragEvent) => {
    if (!drag.step) return;
    e.preventDefault();
    if (!(e.target as Element).closest("[data-step]")) drag.over(target);
  };
  /** The upper half of a card means before it, the lower half before the next one. */
  const overCard = (e: React.DragEvent, upperHalf: boolean, index: number) => {
    if (!drag.step) return;
    e.preventDefault();
    e.stopPropagation();
    drag.over({ ...target, before: upperHalf ? steps[index].id : steps[index + 1]?.id ?? null });
  };

  return (
    <div
      className={styles.column} role="group" aria-label={columnLabel(column, locale)} data-board-column={column} data-owner={lane.ownerUserId ?? ""}
      data-over={isOver && canDrop || undefined} data-refused={drag.step && !canDrop || undefined}
      onDragOver={overColumn}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) drag.over(null); }}
      onDrop={(e) => { e.preventDefault(); drag.drop(); }}
    >
      <div className={byPerson ? styles.personColumnHead : styles.columnHead}>
        <strong>{columnLabel(column, locale)}</strong>
        <StepCount steps={steps} />
        {jira.state === "synced" && !byPerson && <span className={styles.jiraStatus}>{t(`projectSteps.jiraColumn_${column}`)}</span>}
      </div>
      {steps.map((step, index) => (
        <div key={step.id}>
          {dropLine(step.id)}
          <BoardCard step={step} board={board} onDragOver={(e, upperHalf) => overCard(e, upperHalf, index)} />
        </div>
      ))}
      {dropLine(null)}
      {children}
      {adding
        ? <Composer
            p={p} column={column} team={team} ownerUserId={byPerson ? lane.ownerUserId : null} onCancel={() => onAdding(false)}
            onBlocked={(step) => { drag.setBlocked({ step, target }); onAdding(false); }}
          />
        : rights.addStep && <button
            type="button" className={styles.add} aria-label={t("projects.addStepTo", { column: columnLabel(column, locale) })}
            onClick={() => onAdding(true)}
          >{PLUS_ICON}{t("projectSteps.addStep")}</button>}
    </div>
  );
}
