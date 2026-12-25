"use client";
// The List tool: the project's steps as a table that sorts by its heads and is changed in its cells. A row is in ListRow.
import { useCallback, useRef, useState } from "react";
import { useAct, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { DEFAULT_SORT, listRows, type ListColumn, type ListSort } from "@/features/projects/list-view";
import { isFiltering, NO_FILTER, stepFilter, type StepFilter } from "@/features/projects/step-filter";
import { useT } from "@/i18n/client";
import { useIdInUrl, useUrlId } from "@/lib/use-url-id";
import { teamOf, useRights, useSend, withIds } from "../../parts";
import type { ToolProps } from "../../tools/types";
import { StepFilterRow } from "../StepFilterRow";
import { StepPanel } from "../StepPanel";
import { useTakeStep } from "../useTakeStep";
import { CellMenu } from "./CellMenu";
import { AddStepRow } from "./AddStepRow";
import { COLUMN_LABEL, ListRow, type EditColumn } from "./ListRow";
import styles from "./List.module.css";

const COLUMNS: ListColumn[] = ["key", "step", "owner", "status", "due", "waitingOn"];
/** Up to 7 rows show as they are; a longer list starts with 5 and a button for the rest. */
const SHOWN_WHOLE = 7;
const SHOWN_FIRST = 5;

/** The cell whose menu is open. Closing it by a choice or Escape gives the focus back to the cell's button. */
function useOpenCell() {
  const [cell, setCell] = useState<{ stepId: string; column: EditColumn } | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const close = useCallback(() => { setCell(null); trigger.current?.focus(); }, []);
  const toggle = (stepId: string, column: EditColumn, button: HTMLButtonElement) => {
    trigger.current = button;
    setCell(cell?.stepId === stepId && cell.column === column ? null : { stepId, column });
  };
  return { cell, close, toggle, reset: () => setCell(null) };
}

export function List({ p, jira, page, tool }: ToolProps) {
  const { S, seed } = useWorkspace();
  const { actorUserId } = useViewer();
  const act = useAct();
  const t = useT();
  const rights = useRights(p);
  const send = useSend(p);
  const takeStep = useTakeStep(p, send);
  const team = withIds(teamOf(p, seed.seats));
  const [filter, setFilter] = useState<StepFilter>({ ...NO_FILTER });
  const [sort, setSort] = useState<ListSort>(DEFAULT_SORT);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(useUrlId("step"));
  useIdInUrl(open, setOpen, "step");
  const { cell, close, toggle, reset } = useOpenCell();

  const viewer = { day: S.day, me: actorUserId };
  const rows = listRows(p, filter, sort, viewer);
  const visible = all || rows.length <= SHOWN_WHOLE ? rows : rows.slice(0, SHOWN_FIRST);
  const owned = p.steps.flatMap((s) => (s.ownerUserId ? [{ userId: s.ownerUserId, name: s.owner ?? "" }] : []));
  const owners = [...new Map(owned.map((o) => [o.userId, o])).values()];
  const waitingCount = stepFilter(p, { ...NO_FILTER, waiting: true }, viewer).filter((s) => !s.dropped).length;
  const narrow = (next: StepFilter) => { setFilter(next); setAll(false); };
  const sortBy = (column: ListColumn) => {
    setSort({ column, direction: sort.column === column && sort.direction === "asc" ? "desc" : "asc" });
    reset();
  };
  const arrow = sort.direction === "asc" ? "↑" : "↓";
  const sortLabel = sort.column === "attention" ? t("projectSteps.listAttention") : `${t(COLUMN_LABEL[sort.column])} ${arrow}`;
  const add = (text: string) =>
    rights.addStep && send("project.step.added", { stepId: "probe", text }, () => act.project.addStep(p.id, text));

  return <div className={styles.list}>
    {isFiltering(filter) && (
      <button type="button" className={styles.filterChip} onClick={() => narrow({ ...NO_FILTER })}>
        {t("projectSteps.showing", { shown: rows.length, total: p.steps.length })}
      </button>
    )}
    <div className={styles.tableWrap}>
      {/* Paper "Jira pages · new header": the List keeps its filter row inside its card, also when it is the page's first tool. */}
      <div className={styles.toolbar}>
        <StepFilterRow search="projectSteps.searchList" filter={filter} onFilter={narrow} {...{ owners, waitingCount, page, tool }} inline />
      </div>
      <table className={styles.table}>
        <thead><tr>{COLUMNS.map((column) => <SortHead key={column} column={column} sort={sort} onSort={() => sortBy(column)} />)}</tr></thead>
        <tbody>{visible.map((step) => {
          const openColumn = cell?.stepId === step.id ? cell.column : null;
          return <ListRow
            key={step.id} p={p} step={step} rights={rights} openColumn={openColumn}
            menu={openColumn && <CellMenu key={`${step.id}-${openColumn}`} column={openColumn} {...{ p, step, jira, team }} onClose={close} />}
            onCell={(column, button) => toggle(step.id, column, button)} onTake={() => takeStep(step.id)} onOpen={() => setOpen(step.id)}
          />;
        })}</tbody>
      </table>
      {!rows.length && <p className={styles.empty}>{t(p.steps.length ? "projectSteps.emptyFilter" : "projectSteps.emptyList")}</p>}
      <div className={styles.footer}>
        {rights.addStep && <AddStepRow onAdd={add} />}
        <span className={styles.grow} />
        <span>{t("projectSteps.listFooter", { shown: visible.length, total: p.steps.length, sort: sortLabel })}</span>
        {visible.length < rows.length && (
          <button type="button" className={styles.cell} onClick={() => setAll(true)}>{t("projectSteps.showAll")} {rows.length}</button>
        )}
        {sort.column !== "attention" && (
          <button type="button" className={styles.cell} onClick={() => setSort(DEFAULT_SORT)}>{t("projectSteps.listAttention")}</button>
        )}
      </div>
    </div>
    {open && <StepPanel p={p} stepId={open} jira={jira} onClose={() => setOpen(null)} />}
  </div>;
}

function SortHead({ column, sort, onSort }: { column: ListColumn; sort: ListSort; onSort: () => void }) {
  const t = useT();
  const isSorted = sort.column === column;
  const up = sort.direction === "asc";
  return (
    <th scope="col" aria-sort={isSorted ? (up ? "ascending" : "descending") : "none"}>
      <button type="button" aria-label={t("projectSteps.sortBy", { field: t(COLUMN_LABEL[column]) })} onClick={onSort}>
        {t(COLUMN_LABEL[column])}{isSorted ? (up ? " ↑" : " ↓") : ""}
      </button>
    </th>
  );
}
