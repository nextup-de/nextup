"use client";
// The project's board: To do · Doing · Blocked · Done, as a Kanban. Cards are dragged between columns
// and up and down inside one (the order is the team's priority), each column takes a new step at its
// foot, and a click opens the card: owner, due day, details, its tool, its history and the moves (the
// keyboard and touch way to move it). A drop on Blocked asks what blocks it first. Every move is one
// project.* event, asked of the server's rules first, so a card only drags for someone who may move it.
// While the project is planned, the idea's own brief offers its first steps - each added only with a click.
import { useState } from "react";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { board } from "@/features/projects/selectors";
import { STEP_COLUMNS, type ReducedProject, type Step, type StepColumn } from "@/features/projects/types";
import { columnLabel, type JiraRow, type StepHint } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import { teamOf, useRights, withIds } from "./parts";
import { StepDetail } from "./StepDetail";
import { BoardFilters } from "./BoardFilters";
import { StepCard } from "./StepCard";
import { StepComposer } from "./StepComposer";
import { StepHints } from "./StepHints";
import { useBoardDrag } from "./useBoardDrag";
import styles from "./Projects.module.css";
import { useIdInUrl, useUrlId } from "@/lib/use-url-id";

export function ProjectBoard({ p, hints, jira }: { p: ReducedProject; hints: StepHint[]; jira: JiraRow }) {
  const { seed } = useWorkspace();
  const { actorUserId } = useViewer();
  const t = useT();
  const locale = useLocale();
  const r = useRights(p);
  const cols = board(p);
  const team = teamOf(p, seed.seats);
  const mine = (s: Step) => actorUserId !== null && s.ownerUserId === actorUserId;
  const [filter, setFilter] = useState("all"); // "all" | "mine" | "unowned" | an owner's user id
  const shown = (s: Step) => filter === "all" || (filter === "mine" ? mine(s) : filter === "unowned" ? !s.owner : s.ownerUserId === filter);
  const owners = team.filter((m) => m.userId !== null && p.steps.some((s) => s.ownerUserId === m.userId));
  const hidden = p.steps.filter((s) => !shown(s)).length;

  // A planned board with no steps opens with To do's composer, so the first step is one click away.
  const [adding, setAdding] = useState<StepColumn | null>(p.steps.length === 0 && r.addStep ? "todo" : null);
  // The open step sheet is in the address (?step=), so a link opens the card itself.
  const [open, setOpen] = useState<string | null>(useUrlId("step"));
  useIdInUrl(open, setOpen, "step");
  const opened = p.steps.find((s) => s.id === open) ?? null;

  const { drag, setDrag, spot, setSpot, askBlock, setAskBlock, dragged, end, drop, overCard, boardRef, ghost, grip } = useBoardDrag(p, cols);

  return (
    <section className={styles.boardWrap} aria-labelledby={"board-" + p.id}>
      <div className={styles.boardHead}>
        <div className={styles.boardTitle}>
          <h2 id={"board-" + p.id} className={styles.h2}>{t("projects.boardTitle")}</h2>
        </div>
        {p.steps.length > 0 && (
          <BoardFilters filter={filter} setFilter={setFilter} owners={owners} hidden={hidden} />
        )}
      </div>

      {hints.length > 0 && r.addStep && <StepHints p={p} hints={hints} />}

      <div ref={boardRef} className={styles.board} data-dragging={drag ? "true" : undefined}>
        {STEP_COLUMNS.map((col) => {
          const list = cols[col].filter(shown);
          const line = (before: string | null) => dragged && spot?.col === col && spot.before === before ? <div className={styles.dropLine} aria-hidden="true" /> : null;
          const canAdd = r.addStep && col !== "blocked";
          return (
            <div
              key={col} className={styles.column} data-col={col} role="group" aria-label={columnLabel(col, locale)} data-over={dragged && spot?.col === col ? "true" : undefined}
              onDragOver={(e) => {
                if (!dragged) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                // Over the column itself (not a card): the foot of the column.
                if (!(e.target as Element).closest("[data-step]") && (spot?.col !== col || spot.before !== null)) setSpot({ col, before: null });
              }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSpot((o) => (o?.col === col ? null : o)); }}
              onDrop={(e) => { e.preventDefault(); drop(); }}
            >
              <div className={styles.colHead}>
                <span className={styles.colDot} aria-hidden="true" />
                <span className={styles.colName}>{columnLabel(col, locale)}</span>
                {cols[col].length > 0 && <span className={styles.count}>{cols[col].length}</span>}
              </div>
              <div className={styles.colCards}>
                {list.map((s) => (
                  <div key={s.id} className={styles.slot}>
                    {line(s.id)}
                    <StepCard
                      p={p} s={s} dragging={drag === s.id} mine={mine(s)}
                      onDragStart={() => setDrag(s.id)} onDragEnd={end} onDragOver={(e) => overCard(e, col, s)} onOpen={() => setOpen(s.id)} grip={grip} waiting={jira.waiting}
                      ask={askBlock?.id === s.id ? askBlock : null} onAsked={() => setAskBlock(null)}
                    />
                  </div>
                ))}
                {line(null)}
                {list.length === 0 && adding !== col && <p className={styles.colEmpty}>{cols[col].length ? t("projects.colNoneFiltered") : t(("projects.empty_" + col) as "projects.empty_todo")}</p>}
              </div>
              {adding === col
                ? <StepComposer p={p} col={col} team={withIds(team)} focus={p.steps.length > 0} onClose={() => setAdding(null)} />
                : canAdd && (
                  <button type="button" className={styles.addCard} onClick={() => setAdding(col)} aria-label={t("projects.addStepTo", { column: columnLabel(col, locale) })}>
                    <span aria-hidden="true">+</span> {t("projects.addStep")}
                  </button>
                )}
            </div>
          );
        })}
      </div>

      {ghost && <div className={styles.dragGhost} style={{ left: ghost.x, top: ghost.y }} aria-hidden="true">{ghost.text}</div>}
      {opened && <StepDetail p={p} s={opened} jira={jira} onClose={() => setOpen(null)} />}
    </section>
  );
}
