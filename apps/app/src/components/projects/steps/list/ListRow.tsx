"use client";
// One step as a row of the List: owner, status and due day are buttons that open a small menu in their cell.
import type { MouseEvent, ReactNode } from "react";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { stepKey, type ListColumn } from "@/features/projects/list-view";
import type { ReducedProject, Step } from "@/features/projects/types";
import { columnLabel } from "@/features/projects/views";
import type { MessageKey } from "@/i18n";
import { useLocale, useT } from "@/i18n/client";
import type { useRights } from "../../parts";
import styles from "./List.module.css";

export const COLUMN_LABEL = {
  key: "projectSteps.key", step: "projectSteps.listStep", owner: "projectSteps.owner",
  status: "projectSteps.status", due: "projectSteps.due", waitingOn: "projectSteps.waitingOn",
} as const satisfies Record<ListColumn, MessageKey>;

export type EditColumn = "owner" | "status" | "due";

type Props = {
  p: ReducedProject;
  step: Step;
  rights: ReturnType<typeof useRights>;
  /** The column whose menu is open in this row, and that menu. */
  openColumn: EditColumn | null;
  menu: ReactNode;
  onCell: (column: EditColumn, button: HTMLButtonElement) => void;
  onTake: () => void;
  onOpen: () => void;
};

export function ListRow({ p, step, rights, openColumn, menu, onCell, onTake, onOpen }: Props) {
  const { actorUserId } = useViewer();
  const t = useT();
  const mayEdit = !step.dropped && rights.editStep(step);
  const mayTake = !step.owner && !step.dropped && step.column !== "done" && actorUserId && rights.editStep(step);
  // The row itself opens the step, so a press on a cell stays in the cell.
  const cell = (column: EditColumn) => ({
    type: "button" as const,
    "aria-haspopup": "dialog" as const,
    "aria-expanded": openColumn === column,
    onClick: (e: MouseEvent<HTMLButtonElement>) => { e.stopPropagation(); onCell(column, e.currentTarget); },
  });
  const anchored = (column: EditColumn, button: ReactNode) => (
    <td data-label={t(COLUMN_LABEL[column])} className={styles.anchor}>
      {button}
      {openColumn === column && menu}
    </td>
  );
  return (
    <tr data-done={step.column === "done" || undefined} data-dropped={!!step.dropped || undefined} onClick={onOpen}>
      <td data-label={t(COLUMN_LABEL.key)} className={styles.key}>{stepKey(step)}</td>
      <td data-label={t(COLUMN_LABEL.step)}>
        <button type="button" className={styles.step} aria-label={t("projectSteps.openStep", { text: step.text })} onClick={onOpen}>{step.text}</button>
      </td>
      {anchored("owner", mayTake
        ? <button type="button" className={styles.take} onClick={(e) => { e.stopPropagation(); onTake(); }}>{t("projectSteps.takeItArrow")}</button>
        : <button {...cell("owner")} className={styles.cell} disabled={!mayEdit} aria-label={t("projectSteps.changeOwner")}><OwnerText step={step} /></button>)}
      {anchored("status", <StatusButton step={step} button={cell("status")} disabled={!!step.dropped || !rights.moveStep(step)} />)}
      {anchored("due", <DueButton step={step} button={cell("due")} disabled={!mayEdit} />)}
      <td data-label={t(COLUMN_LABEL.waitingOn)} className={styles.waiting}><WaitingText p={p} step={step} /></td>
    </tr>
  );
}

function OwnerText({ step }: { step: Step }) {
  const { actorUserId } = useViewer();
  const t = useT();
  if (actorUserId && step.ownerUserId === actorUserId) return t("projectSteps.you");
  return step.owner || t("projectSteps.noOwner");
}

type CellButton = { step: Step; button: React.ComponentProps<"button">; disabled: boolean };

function StatusButton({ step, button, disabled }: CellButton) {
  const t = useT();
  const locale = useLocale();
  return (
    <button {...button} className={styles.status} data-status={step.column} disabled={disabled} aria-label={t("projectSteps.changeStatus")}>
      {columnLabel(step.column, locale)}
    </button>
  );
}

/** Late in words, the days left for a step in work, else the plain date. */
function DueButton({ step, button, disabled }: CellButton) {
  const { S, f } = useWorkspace();
  const t = useT();
  const { dueDay } = step;
  const show = (tone: "none" | "late" | "soon" | "date", text: string) => (
    <button {...button} className={styles.cell} data-due={tone} disabled={disabled} aria-label={t("projectSteps.changeDue")}>{text}</button>
  );
  if (dueDay === null) return show("none", t("projectSteps.noDate"));
  const late = !step.dropped && step.column !== "done" && dueDay < S.day;
  if (late) return show("late", `${t("projects.lateShort")} · ${f(dueDay)}`);
  if (step.column === "doing") return show("soon", t("projectSteps.dueIn", { date: f(dueDay), count: dueDay - S.day }));
  return show("date", f(dueDay));
}

/** Who the step waits on and for how long, else the lead's open asks for help with it. */
function WaitingText({ p, step }: { p: ReducedProject; step: Step }) {
  const { S, seed } = useWorkspace();
  const t = useT();
  const { waitingOn } = step;
  const seat = waitingOn?.kind === "person" ? seed.seats.find((s) => s.userId === waitingOn.userId) : undefined;
  const name = seat?.label ?? waitingOn?.name;
  if (name) return t("projectSteps.listWaiting", { name, days: S.day - step.movedDay });
  const asks = p.helpAsks.filter((a) => a.stepId === step.id && a.answeredDay === null).map((a) => a.text).join(" · ");
  return asks || <span className={styles.none}>—</span>;
}
