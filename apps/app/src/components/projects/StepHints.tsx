"use client";
// While the project is planned, the idea's own brief offers its first steps - each added only with a click.
import { useDemo } from "@/components/dashboard/DemoProvider";
import type { ReducedProject } from "@/features/projects/types";
import type { StepHint } from "@/features/projects/views";
import { useT } from "@/i18n/client";
import { useSend } from "./parts";
import styles from "./Projects.module.css";

export function StepHints({ p, hints }: { p: ReducedProject; hints: StepHint[] }) {
  const { act } = useDemo();
  const t = useT();
  const send = useSend(p);
  return (
  <div className={styles.suggest} role="group" aria-label={t("projects.suggestedSteps")}>
    <div className={styles.suggestHead}>{t("projects.suggestedSteps")}</div>
    {hints.map((h) => (
      <div key={h.text} className={styles.suggestRow}>
        <span className={styles.suggestLabel}>{h.label}</span>
        <span className={styles.suggestText}>{h.text}</span>
        <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" onClick={() => send("project.step.added", { stepId: "probe", text: h.text }, () => act.project.addStep(p.id, h.text))} aria-label={t("projects.addStepNamed", { text: h.text })}>{t("projects.add")}</button>
      </div>
    ))}
  </div>
  );
}
