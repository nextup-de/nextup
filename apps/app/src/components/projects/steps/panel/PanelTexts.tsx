"use client";
// The title and the note of a step: saved when the field is left, plain text for whoever may only read.
import { useState } from "react";
import type { Step } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import type { StepPanelState } from "./useStepPanel";
import styles from "./Panel.module.css";

type Props = { step: Step; panel: StepPanelState };

export function StepTitle({ step, panel }: Props) {
  const t = useT();
  const [title, setTitle] = useState(step.text);
  if (!panel.canEdit) return <h2 className={styles.title}>{step.text}</h2>;
  const save = () => {
    const text = title.trim();
    if (!text) setTitle(step.text);
    else if (text !== step.text) panel.change({ text });
  };
  return (
    <textarea
      className={`nh-input ${styles.titleInput}`} value={title} onChange={(e) => setTitle(e.target.value)} onBlur={save}
      aria-label={t("projectSteps.title")} maxLength={500} rows={2}
    />
  );
}

export function StepNote({ step, panel }: Props) {
  const t = useT();
  const [note, setNote] = useState(step.note);
  if (!panel.canEdit && !step.note) return null;
  const id = `panel-note-${step.id}`;
  const save = () => { if (note.trim() !== step.note) panel.change({ note: note.trim() }); };
  return (
    <section className={styles.section}>
      <label className={styles.label} htmlFor={id}>{t("projectSteps.details")}</label>
      {panel.canEdit
        ? <textarea
            id={id} className="nh-input" value={note} onChange={(e) => setNote(e.target.value)} onBlur={save}
            maxLength={2000} placeholder={t("projectSteps.note")} rows={3}
          />
        : <p id={id} className={styles.note}>{step.note}</p>}
    </section>
  );
}
