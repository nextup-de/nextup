"use client";
// One milestone on the Milestones tool: its state and days, its steps with the progress bar, the steps to add and whether it will
// ship on time. What is open (the menu, the step picker) is held by Milestones: one at a time.
import { askDraft, type MilestoneCard, type MilestonesKey } from "@/features/projects/milestones-view";
import { stepKey } from "@/features/projects/list-view";
import type { ReducedProject, Step } from "@/features/projects/types";
import { columnLabel } from "@/features/projects/views";
import { PersonFace } from "@/components/ui/elements";
import { useAct, useWorkspace } from "@/components/workspace/contexts";
import { useLocale, useT } from "@/i18n/client";
import { useSend } from "../../parts";
import { useMilestoneText } from "./useMilestoneText";
import { VersionChips } from "./VersionChips";
import styles from "./Milestones.module.css";

type Ask = NonNullable<MilestoneCard["ask"]>;
/** The step whose panel opens, with a comment written for it but not sent. */
export type OpenStep = { stepId: string; draft?: string };
type ArticleProps = {
  p: ReducedProject; card: MilestoneCard; editor: boolean; syncing: boolean; onPanel: (open: OpenStep) => void;
  menuOpen: boolean; onMenu: (open: boolean) => void;
  picking: boolean; onPicking: (open: boolean) => void;
};

const STATE_KEY: Record<MilestoneCard["state"], MilestonesKey> = {
  planned: "statePlanned", running: "stateRunning", atRisk: "stateAtRisk", shipped: "stateShipped",
};

export function MilestoneArticle({ p, card, editor, syncing, onPanel, menuOpen, onMenu, picking, onPicking }: ArticleProps) {
  const act = useAct();
  const send = useSend(p);
  const tx = useMilestoneText();
  const m = card.milestone;
  const ship = () => {
    const shipped = card.state !== "shipped";
    onMenu(false);
    send("project.milestone.edited", { milestoneId: m.id, shipped }, () => act.project.milestone.edit(p.id, m.id, { shipped }));
  };
  const assign = (stepId: string) =>
    send("project.step.edited", { stepId, milestoneId: m.id }, () => act.project.editStep(p.id, stepId, { milestoneId: m.id }));
  /** Opens the blocked step with the question to its person written, not sent. */
  const ask = ({ step, name }: Ask) => onPanel({ stepId: step.id, draft: askDraft(step, { name }, tx("askIntro")).text });
  return <article className={styles.card} data-state={card.state} aria-label={m.title}>
    <header className={styles.head}>
      <h3>{m.title}</h3>
      <span className={styles.state} data-state={card.state}>{tx(STATE_KEY[card.state])}</span>
      {syncing && <VersionChips m={m} />}
      <span className={styles.spacer} />
      <Days card={card} />
      <PersonFace name={p.lead} size="sm" />
      {editor && <CardMenu card={card} open={menuOpen} onOpen={onMenu} onShip={ship} />}
    </header>
    {card.progress.total > 0 ? <CardSteps card={card} onStep={(stepId) => onPanel({ stepId })} /> : (
      <p className={styles.hint}>
        {tx("noSteps")}
        {editor && <> · <button type="button" className={styles.link} aria-expanded={picking} onClick={() => onPicking(!picking)}>{tx("addSteps")}</button></>}
      </p>
    )}
    {picking && <StepPicker p={p} onAssign={assign} onClose={() => onPicking(false)} />}
    {card.state !== "shipped" && <EstimateLine card={card} onAsk={ask} />}
  </article>;
}

/** When it starts and ships, and how many days are left. */
function Days({ card }: { card: MilestoneCard }) {
  const { f } = useWorkspace();
  const tx = useMilestoneText();
  const { startDay, dueDay } = card.milestone;
  const left = card.daysLeft >= 0 ? tx("daysLeft", { count: card.daysLeft }) : tx("daysLate", { count: -card.daysLeft });
  return <>
    <span className={styles.when}>{startDay !== null ? tx("startsShips", { start: f(startDay) }) : tx("shipsLead")}</span>
    <span className={styles.pill}>{f(dueDay)}{card.state !== "shipped" && <> · {left}</>}</span>
  </>;
}

/** The ⋯ menu: mark it shipped, or take that back. */
function CardMenu({ card, open, onOpen, onShip }: { card: MilestoneCard; open: boolean; onOpen: (open: boolean) => void; onShip: () => void }) {
  const tx = useMilestoneText();
  return <span className={styles.menuWrap}>
    <button type="button" className={styles.more} aria-label={tx("menu", { title: card.milestone.title })} aria-haspopup="menu" aria-expanded={open}
      onClick={() => onOpen(!open)}>⋯</button>
    {open && <div role="menu" className={styles.menu} onKeyDown={(e) => { if (e.key === "Escape") onOpen(false); }}>
      <button type="button" role="menuitem" autoFocus onClick={onShip}>{tx(card.state === "shipped" ? "reopen" : "markShipped")}</button>
    </div>}
  </span>;
}

/** The progress bar with its count, and the steps; a click opens a step. */
function CardSteps({ card, onStep }: { card: MilestoneCard; onStep: (stepId: string) => void }) {
  const t = useT();
  const tx = useMilestoneText();
  const progress = tx("progress", { done: card.progress.done, total: card.progress.total });
  const blocked = card.steps.filter((s) => s.column === "blocked").length;
  return <>
    <div className={styles.progressRow}>
      <div className={styles.bar} role="img" aria-label={progress}>{card.steps.map((step) => <span key={step.id} data-column={step.column} />)}</div>
      <span className={styles.progressText}>{progress}{blocked > 0 && <> · <b>{t("projectPlan.milestonesBlocked", { count: blocked })}</b></>}</span>
    </div>
    <ul className={styles.steps}>
      {card.steps.map((step) => <li key={step.id} data-column={step.column}>
        <span className={styles.key}>{stepKey(step)}</span>
        <button type="button" className={styles.step} onClick={() => onStep(step.id)}>{step.text}</button>
        <StepState step={step} />
      </li>)}
    </ul>
  </>;
}

/** Where a step stands; an open one that waits on someone reads as blocked, with their name. */
function StepState({ step }: { step: Step }) {
  const t = useT();
  const locale = useLocale();
  const waitsOn = step.column !== "done" ? step.waitingOn?.name : undefined;
  return <span className={styles.stepState} data-column={waitsOn ? "blocked" : step.column}>
    {waitsOn ? `${t("projectSteps.waitingOn")} ${waitsOn}` : columnLabel(step.column, locale)}
  </span>;
}

/** The project's steps that have no milestone yet, each with its Add button. */
function StepPicker({ p, onAssign, onClose }: { p: ReducedProject; onAssign: (stepId: string) => void; onClose: () => void }) {
  const tx = useMilestoneText();
  const free = p.steps.filter((s) => !s.dropped && !s.milestoneId);
  return <div className={styles.picker} role="group" aria-label={tx("pickerLabel")}>
    {free.map((s) => <div key={s.id} className={styles.pickRow}>
      <span>{s.text}</span><button type="button" className={styles.control} onClick={() => onAssign(s.id)}>{tx("pickerAdd")}</button>
    </div>)}
    {free.length === 0 && <p className={styles.hint}>{tx("pickerEmpty")}</p>}
    <button type="button" className={styles.control} onClick={onClose}>{tx("pickerClose")}</button>
  </div>;
}

/** Will it ship on time, how that is worked out, and whom to ask when a blocked step waits on a person. */
function EstimateLine({ card, onAsk }: { card: MilestoneCard; onAsk: (ask: Ask) => void }) {
  const tx = useMilestoneText();
  const { estimate, ask } = card;
  const lateDays = estimate.kind === "some" ? estimate.lateDays : 0;
  const onTime = estimate.kind === "none" ? tx("estimateNone") : tx("estimateOnTime");
  return <p className={styles.estimate} data-risk={lateDays > 0 || undefined}>
    <span className={styles.dot} aria-hidden="true" />
    {lateDays > 0 ? tx("estimateLate", { count: lateDays }) : onTime}
    <span className={styles.info} role="img" tabIndex={0} aria-label={`${tx("estimateInfoLabel")}: ${tx("estimateInfo")}`} title={tx("estimateInfo")}>ⓘ</span>
    {ask && <button type="button" className={`${styles.link} ${styles.nudge}`} onClick={() => onAsk(ask)}>{tx("ask", { name: ask.name })}</button>}
  </p>;
}
