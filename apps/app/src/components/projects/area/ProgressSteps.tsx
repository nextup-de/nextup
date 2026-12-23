"use client";
// Projects › Progress, the Steps card: one row per project that is not stopped - how far its board has come, the stuck
// and late steps, and "all steps done" once it is. Projects only; the rows come from features/projects/progress-view.ts.
import { useWorkspace } from "@/components/workspace/contexts";
import { SectionCard, ShowAll, useCapped } from "@/components/ui/elements";
import { stepProgress } from "@/features/projects/progress-view";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { ProgressStepRow } from "./ProgressStepRow";
import ui from "@/components/dashboard/shared/ui.module.css";
import styles from "./Area.module.css";

export function ProgressSteps({ list }: { list: readonly ReducedProject[] }) {
  const { S } = useWorkspace();
  const t = useT();
  const rows = stepProgress(list, S.day);
  const capped = useCapped(rows);
  return (
    <SectionCard title={t("progress.stepsHead")} name="steps">
      {rows.every((r) => r.total === 0) ? (
        <div className={ui.emptyLine}>{t("progress.stepsEmpty")}</div>
      ) : (
        <>
          <ul className={styles.rows}>{capped.shown.map((r) => <ProgressStepRow key={r.id} r={r} />)}</ul>
          <ShowAll list={capped} showAll={(count) => t("common.showAll", { count })} showLess={t("common.showLess")} />
        </>
      )}
    </SectionCard>
  );
}
