"use client";
// Go-live card: the stage track and what each stage means.
import type { GoLiveView } from "@/features/pilot/go-live-view";
import { useFormat, useT } from "@/i18n/client";
import { SectionCard } from "@/components/ui/elements";
import s from "./settings.module.css";
import styles from "./GoLive.module.css";

export function GoLiveStageCard({ view, since }: { view: Extract<GoLiveView, { kind: "stage" }>; since: string }) {
  const t = useT();
  const f = useFormat();
  return (
    <SectionCard name="stage">
      <ol className={styles.track} data-testid="settings-golive-track">
        {view.track.map((step) => (
          <li key={step.stage} className={styles.step} data-state={step.state} data-stage={step.stage} aria-current={step.state === "current" ? "step" : undefined}>
            <span className={styles.dot} aria-hidden="true" />
            <span className={styles.stepName}>{t(step.label)}</span>
            <span className={styles.stepNote}>
              {step.state === "current" ? t("settingsGoLive.since", { date: f.date(since, "day") }) : step.state === "next" ? t("settingsGoLive.next") : step.state === "later" ? t("settingsGoLive.afterPilot") : ""}
            </span>
          </li>
        ))}
      </ol>
      <div className={styles.meaning} role="table" data-testid="settings-golive-meaning">
        <span role="columnheader" />
        {view.track.map((step) => <span key={step.stage} role="columnheader">{t(step.label)}</span>)}
        {view.meaning.flatMap((row) => [
          <span key={row.label} role="rowheader">{t(row.label)}</span>,
          ...view.track.map((step) => <span key={`${row.label}-${step.stage}`} role="cell" data-current={step.state === "current" ? "" : undefined}>{t(row.values[step.stage])}</span>),
        ])}
      </div>
      {view.liveLine ? <p className={s.help}>{t(view.liveLine)}</p> : null}
    </SectionCard>
  );
}
