"use client";
// One step, open beside the page: its facts, its text, the steps inside, the talk about it. State and keyboard are in
// panel/useStepPanel.
import { useRef } from "react";
import type { ReducedProject, Step } from "@/features/projects/types";
import type { JiraRow } from "@/features/projects/views";
import { useT } from "@/i18n/client";
import { MarkBlockedForm } from "./MarkBlockedForm";
import { Checklist } from "./panel/Checklist";
import { Comments } from "./panel/Comments";
import { HelpHistory } from "./panel/HelpHistory";
import { PanelFields } from "./panel/PanelFields";
import { PanelHead } from "./panel/PanelHead";
import { StepNote, StepTitle } from "./panel/PanelTexts";
import { useStepPanel, type StepPanelState } from "./panel/useStepPanel";
import styles from "./panel/Panel.module.css";

type Props = { p: ReducedProject; stepId: string; jira: JiraRow; onClose: () => void; draftComment?: string };

export function StepPanel(props: Props) {
  const step = props.p.steps.find((s) => s.id === props.stepId);
  return step ? <Panel key={step.id} {...props} step={step} /> : null;
}

function Panel({ p, step, jira, onClose, draftComment }: Props & { step: Step }) {
  const t = useT();
  const dialog = useRef<HTMLDivElement>(null);
  const panel = useStepPanel(p, step, dialog, onClose);
  const shared = { p, step, jira, panel };
  return <>
    <button type="button" className={styles.scrim} onClick={onClose} aria-label={t("projects.closeStep")} tabIndex={-1} />
    <div ref={dialog} className={styles.panel} role="dialog" aria-modal="true" aria-label={step.text} tabIndex={-1} onKeyDown={panel.onKeyDown}>
      <PanelHead {...shared} onClose={onClose} />
      <div className={styles.body}>
        <StepTitle step={step} panel={panel} />
        <PanelFields {...shared} />
        {step.column === "blocked" && step.why && <p className={styles.note}>{step.why}</p>}
        {panel.blocking && <MarkBlockedForm p={p} step={step} onDone={() => panel.setBlocking(false)} onCancel={() => panel.setBlocking(false)} />}
        <StepNote step={step} panel={panel} />
        <Checklist p={p} step={step} />
        <Comments p={p} step={step} draftComment={draftComment} />
        <HelpHistory p={p} step={step} />
        {panel.removing && <RemoveQuestion panel={panel} onClose={onClose} />}
      </div>
      {panel.canMove && <footer className={styles.foot}>
        <button type="button" className="nh-btn" onClick={() => panel.setBlocking(true)}>{t("projectSteps.markBlocked")}</button>
        {step.column !== "done" && (
          <button type="button" className="nh-btn nh-btn-primary" onClick={() => panel.move("done")}>{t("projectSteps.markDone")}</button>
        )}
      </footer>}
    </div>
  </>;
}

function RemoveQuestion({ panel, onClose }: { panel: StepPanelState; onClose: () => void }) {
  const t = useT();
  return (
    <div className={styles.section}>
      <span>{t("projectSteps.removeConfirm")}</span>
      <div className={styles.row}>
        <button type="button" className="nh-btn" onClick={() => { if (panel.change({ removed: true })) onClose(); }}>{t("projectSteps.remove")}</button>
        <button type="button" className={styles.link} onClick={() => panel.setRemoving(false)}>{t("projectSteps.cancel")}</button>
      </div>
    </div>
  );
}
