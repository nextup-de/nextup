"use client";
// One step as a card on the Board: its key and owner, the text, what it waits on, and its due day or the day it was done.
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { PersonFace } from "@/components/ui/elements";
import type { Step } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import type { BoardShared } from "./BoardColumn";
import styles from "./Board.module.css";

const icon = { width: "14", height: "14", viewBox: "0 0 24 24", "aria-hidden": true, focusable: "false", fill: "none", stroke: "currentColor" } as const;
const CHECK_ICON = (
  <svg {...icon} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="4" y="4" width="16" height="16" rx="4" /><path d="M8.5 12.2l2.4 2.4 4.6-5" />
  </svg>
);
const DONE_ICON = <svg {...icon} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;

type CardProps = { step: Step; board: BoardShared };
type Props = CardProps & {
  /** The browser's drag is over this card, in its upper or its lower half. */
  onDragOver: (e: React.DragEvent, upperHalf: boolean) => void;
};

export function BoardCard({ step, board, onDragOver }: Props) {
  const t = useT();
  const { jira, drag } = board;
  const movable = board.rights.moveStep(step) && !step.dropped;
  const onOpen = () => board.onOpen(step.id);
  const onDragStart = (e: React.DragEvent) => {
    drag.start(step.id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", step.id);
  };
  const overCard = (e: React.DragEvent) => {
    const { top, height } = e.currentTarget.getBoundingClientRect();
    onDragOver(e, e.clientY < top + height / 2);
  };
  return (
    <article
      className={styles.card} data-step={step.id} data-done={step.column === "done" || undefined} data-dropped={!!step.dropped || undefined}
      data-dragging={drag.step?.id === step.id || undefined} draggable={movable}
      onClick={(e) => { if (!(e.target as Element).closest("button")) onOpen(); }}
      onDragStart={onDragStart} onDragEnd={drag.end} onDragOver={overCard}
    >
      <div className={styles.cardTop}>
        <span className={styles.check}>{CHECK_ICON}</span>
        <span className={styles.key}>
          {step.external?.key ?? (jira.waiting ? <span title={t("projects.waitKeyTitle")}>{t("projects.waitKey")}</span> : null)}
        </span>
        {hasOwner(step) ? <PersonFace name={step.owner ?? ""} size="sm" /> : <span className={styles.nobody} aria-hidden="true" />}
      </div>
      <button type="button" className={styles.cardOpen} onClick={onOpen} aria-label={t("projectSteps.openStep", { text: step.text })}>{step.text}</button>
      {step.checklist.length > 0 && <ChecklistProgress step={step} />}
      <WaitingNote step={step} />
      <OpenAsks step={step} board={board} />
      <CardFoot step={step} board={board} />
      {movable && <button
        type="button" className={styles.grip} aria-label={t("projectSteps.dragStep", { text: step.text })} tabIndex={-1}
        onPointerDown={(e) => drag.grab(e, step.id)} onPointerMove={drag.point} onPointerUp={drag.drop} onPointerCancel={drag.end}
      >⠿</button>}
    </article>
  );
}

const hasOwner = (step: Step): boolean => Boolean(step.ownerUserId || step.owner);

function ChecklistProgress({ step }: { step: Step }) {
  const t = useT();
  const count = { done: step.checklist.filter((item) => item.done).length, total: step.checklist.length };
  return (
    <div className={styles.progress} role="img" aria-label={t("projectSteps.checklistProgress", count)}>
      <span className={styles.segments}>{step.checklist.map((item) => <span key={item.id} data-done={item.done || undefined} />)}</span>
      <span>{t("projectSteps.progressOf", count)}</span>
    </div>
  );
}

/** Who the step waits on, else why it is blocked. */
function WaitingNote({ step }: { step: Step }) {
  const t = useT();
  if (step.waitingOn) {
    return (
      <div className={styles.note}>
        <span className={styles.dot} aria-hidden="true" />
        <span>{t("projectSteps.waitingOn")} <b>{step.waitingOn.name ?? t("projectSteps.waitingNobody")}</b></span>
      </div>
    );
  }
  if (step.column !== "blocked" || !step.why) return null;
  return <div className={styles.note}><span className={styles.dot} data-tone="problem" aria-hidden="true" /><span>{step.why}</span></div>;
}

/** The lead's asks for help with this step that nobody answered yet. */
function OpenAsks({ step, board: { p, nameOf } }: CardProps) {
  const { S } = useWorkspace();
  const t = useT();
  return p.helpAsks.filter((ask) => ask.stepId === step.id && ask.answeredDay === null).map((ask) => {
    const by = nameOf(ask.byUserId);
    return (
      <div className={styles.ask} key={ask.id}>
        <span className={styles.askText}>{ask.text}</span>
        <span className={styles.askMeta}>
          {t("projectSteps.askedBy")}{by && <> <b>{by}</b></>} · {t("projectSteps.daysAgo", { count: Math.max(0, S.day - ask.day) })}
        </span>
      </div>
    );
  });
}

function CardFoot({ step, board }: CardProps) {
  if (step.column === "done" && !step.dropped) return <DoneLine step={step} />;
  return hasOwner(step) ? <OwnedFoot step={step} /> : <UnownedFoot step={step} board={board} />;
}

/** The day it was done, and how many days before or after its due day that was. */
function DoneLine({ step }: { step: Step }) {
  const { f } = useWorkspace();
  const t = useT();
  const doneDay = step.doneDay ?? step.movedDay;
  const early = step.dueDay === null ? 0 : step.dueDay - doneDay;
  return (
    <div className={styles.doneLine}>
      <span className={styles.doneIcon}>{DONE_ICON}</span>
      <span>
        {t("projectSteps.doneOn", { date: f(doneDay) })}
        {early !== 0 && ` · ${t(early > 0 ? "projectSteps.doneEarly" : "projectSteps.doneLate", { count: Math.abs(early) })}`}
      </span>
    </div>
  );
}

function OwnedFoot({ step }: { step: Step }) {
  return <div className={styles.cardFoot}><span>{step.owner}</span>{step.dueDay !== null && <OwnedDue step={step} dueDay={step.dueDay} />}</div>;
}

/** A step somebody works on counts down to its day; one nobody owns shows the plain date (UnownedFoot). */
function OwnedDue({ step, dueDay }: { step: Step; dueDay: number }) {
  const { S, f } = useWorkspace();
  const t = useT();
  if (dueDay < S.day) return <span className={styles.due} data-tone="late">{`${t("projects.lateShort")} · ${f(dueDay)}`}</span>;
  if (step.column !== "doing") return <span className={styles.due}>{f(dueDay)}</span>;
  return <span className={styles.due} data-tone="soon">{t("projectSteps.dueIn", { date: f(dueDay), count: dueDay - S.day })}</span>;
}

function UnownedFoot({ step, board }: CardProps) {
  const { S, f } = useWorkspace();
  const { actorUserId } = useViewer();
  const t = useT();
  const mayTake = actorUserId && board.rights.editStep(step);
  return (
    <div className={styles.cardFoot}>
      <span className={styles.nobodyLine}>
        {t("projectSteps.noOwner")}
        {mayTake && <>
          {" · "}
          <button type="button" className={styles.take} onClick={() => board.takeStep(step.id)}>{t("projectSteps.takeItArrow")}</button>
        </>}
      </span>
      {step.dueDay !== null && <span className={styles.due} data-tone={step.dueDay < S.day ? "late" : undefined}>{f(step.dueDay)}</span>}
    </div>
  );
}
