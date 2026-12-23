"use client";
// The Board tool: the project's steps as cards in four columns, in one lane or in one lane per person. Dragging is in
// useBoardDrag, a column in BoardColumn, a card in BoardCard.
import { useEffect, useState } from "react";
import { useAct, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { PersonFace } from "@/components/ui/elements";
import { boardLanes, type BoardLane } from "@/features/projects/board-view";
import { isFiltering, NO_FILTER, olderDoneCount, stepFilter, type StepFilter } from "@/features/projects/step-filter";
import { STEP_COLUMNS, type StepColumn } from "@/features/projects/types";
import { columnLabel } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import { teamOf, useRights, useSend, withIds } from "../../parts";
import type { ToolProps } from "../../tools/types";
import { MarkBlockedForm } from "../MarkBlockedForm";
import { StepFilterRow } from "../StepFilterRow";
import { StepPanel } from "../StepPanel";
import { useTakeStep } from "../useTakeStep";
import { BoardColumn, StepCount, type BoardShared } from "./BoardColumn";
import { useBoardDrag, type BoardDrag } from "./useBoardDrag";
import styles from "./Board.module.css";

/**
 * The step whose panel is open. Local state only: the Steps page also holds the List, which owns ?step=; two panels would
 * overlap and repeat field ids. The panel closes on Escape even when the focus fell to the page (a field that blurred, a button
 * that went away); the panel's own Escape handling runs first and prevents this one.
 */
function useOpenStep() {
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) setOpen(null); };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);
  return [open, setOpen] as const;
}

export function Board({ p, hints, jira, page, tool }: ToolProps) {
  const { S, seed } = useWorkspace();
  const { actorUserId } = useViewer();
  const act = useAct();
  const t = useT();
  const rights = useRights(p);
  const send = useSend(p);
  const takeStep = useTakeStep(p, send);
  const team = withIds(teamOf(p, seed.seats));
  const [filter, setFilter] = useState<StepFilter>({ ...NO_FILTER, hideOldDone: true });
  const [groupBy, setGroupBy] = useState<"status" | "person">("status");
  const [folded, setFolded] = useState<string[]>([]);
  const [adding, setAdding] = useState<{ column: StepColumn; lane: string } | null>(null);
  const [open, setOpen] = useOpenStep();

  const viewer = { day: S.day, me: actorUserId };
  const shown = stepFilter(p, filter, viewer);
  const owners = boardLanes(p.steps, { groupBy: "person" }).filter((l) => l.ownerUserId);
  const waitingCount = stepFilter(p, { ...NO_FILTER, waiting: true }, viewer).filter((s) => !s.dropped).length;
  const older = olderDoneCount(p, S.day);
  const byPerson = groupBy === "person";
  const nameOf = (userId: string | null) => (userId ? team.find((m) => m.userId === userId)?.name ?? null : null);
  const ownerName = (userId: string | null) => owners.find((l) => l.ownerUserId === userId)?.owner ?? nameOf(userId) ?? "";
  const drag = useBoardDrag(p, { rights, send, byPerson, ownerName });
  const board: BoardShared = { p, jira, team, rights, drag, byPerson, nameOf, takeStep, onOpen: setOpen };
  const addSuggested = (text: string) => send("project.step.added", { stepId: "probe", text }, () => act.project.addStep(p.id, text));
  const toggleLane = (id: string) => setFolded((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));

  return <div className={styles.board}>
    <StepFilterRow
      search="projectSteps.searchBoard" filter={filter} onFilter={setFilter} waitingCount={waitingCount} page={page} tool={tool}
      owners={owners.map((l) => ({ userId: l.ownerUserId as string, name: l.owner ?? "" }))} group={{ value: groupBy, onChange: setGroupBy }}
    />
    {hints.length > 0 && rights.addStep && <SuggestedSteps hints={hints} onAdd={addSuggested} />}
    {shown.length === 0 && <p>{t(p.steps.length ? "projectSteps.emptyFilter" : "projectSteps.emptyBoard")}</p>}
    {byPerson && <ColumnNames lane={boardLanes(shown, { groupBy: "status" })[0]} />}
    {boardLanes(shown, { groupBy }).map((lane) => {
      const isFolded = folded.includes(lane.id);
      return <div key={lane.id} className={byPerson ? styles.lane : undefined} data-unowned={byPerson && !lane.ownerUserId || undefined}>
        {byPerson && <LaneHead lane={lane} folded={isFolded} onToggle={() => toggleLane(lane.id)} />}
        {!isFolded && <div className={styles.columns}>
          {STEP_COLUMNS.map((column) => <BoardColumn
            key={column} board={board} lane={lane} column={column}
            adding={adding?.column === column && adding.lane === lane.id} onAdding={(on) => setAdding(on ? { column, lane: lane.id } : null)}
          >
            {column === "done" && older > 0 && filter.hideOldDone && !byPerson && (
              <button type="button" className={styles.older} onClick={() => setFilter({ ...filter, hideOldDone: false })}>
                {t("projectSteps.showOlder", { count: older })}
              </button>
            )}
          </BoardColumn>)}
        </div>}
      </div>;
    })}
    {isFiltering(filter) && (
      <button type="button" className={styles.filterChip} onClick={() => setFilter({ ...NO_FILTER, hideOldDone: filter.hideOldDone })}>
        {t("projectSteps.showing", { shown: shown.length, total: p.steps.length })}
      </button>
    )}
    {drag.blocked && <BlockedDrop p={p} drag={drag} blocked={drag.blocked} />}
    {drag.ghost && <div className={styles.ghost} style={{ left: drag.ghost.x, top: drag.ghost.y }} aria-hidden="true">{drag.step?.text}</div>}
    {open && <StepPanel p={p} stepId={open} jira={jira} onClose={() => setOpen(null)} />}
  </div>;
}

/** Steps the raised idea names, each added with one click. */
function SuggestedSteps({ hints, onAdd }: { hints: ToolProps["hints"]; onAdd: (text: string) => void }) {
  const t = useT();
  return (
    <div className={styles.hints} role="group" aria-label={t("projects.suggestedSteps")}>
      <strong>{t("projects.suggestedSteps")}</strong>
      {hints.map((hint) => <div className={styles.hint} key={hint.text}>
        <span>{hint.label} · {hint.text}</span>
        <button
          type="button" className="nh-btn nh-btn-ghost nh-btn-sm" aria-label={t("projects.addStepNamed", { text: hint.text })}
          onClick={() => onAdd(hint.text)}
        >{t("projectSteps.add")}</button>
      </div>)}
    </div>
  );
}

/** Above the lanes of people: each column's name once, with its steps over all lanes. */
function ColumnNames({ lane }: { lane: BoardLane }) {
  const locale = useLocale();
  return (
    <div className={styles.columnNames}>
      {STEP_COLUMNS.map((column) => <strong key={column}>{columnLabel(column, locale)}<StepCount steps={lane.columns[column]} /></strong>)}
    </div>
  );
}

function LaneHead({ lane, folded, onToggle }: { lane: BoardLane; folded: boolean; onToggle: () => void }) {
  const { actorUserId } = useViewer();
  const t = useT();
  const isMe = lane.ownerUserId !== null && lane.ownerUserId === actorUserId;
  return (
    <button type="button" className={styles.laneHead} aria-expanded={!folded} onClick={onToggle}>
      <span aria-hidden="true">{folded ? "▸" : "▾"}</span>
      {lane.ownerUserId && <PersonFace name={lane.owner ?? ""} size="sm" />}
      <strong>{isMe ? t("projectSteps.you") : lane.owner ?? t("projects.noOwner")}</strong>
      {lane.count > 0 && <span className={styles.count}>{lane.count}</span>}
    </button>
  );
}

/** A card dropped on Blocked: it moves once the form says what it waits for, and only then changes its owner. */
function BlockedDrop({ p, drag, blocked }: { p: ToolProps["p"]; drag: BoardDrag; blocked: NonNullable<BoardDrag["blocked"]> }) {
  const { step, target } = blocked;
  const done = () => { drag.reassign(step, target); drag.setBlocked(null); };
  return <div className={styles.blocked}><MarkBlockedForm key={step.id} p={p} step={step} onCancel={() => drag.setBlocked(null)} onDone={done} /></div>;
}
