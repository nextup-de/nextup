"use client";
// One project on the Steps card: its board as a bar, and the stuck and late steps.
import Link from "next/link";
import { useWorkspace } from "@/components/workspace/contexts";
import { ProgressBar } from "@/components/ui/elements";
import type { StepProgress } from "@/features/projects/progress-view";
import { projectLabel } from "@/features/projects/selectors";
import { useT } from "@/i18n/client";
import styles from "./Area.module.css";

export function ProgressStepRow({ r }: { r: StepProgress }) {
  const { href } = useWorkspace();
  const t = useT();
  const done = r.allDone
    ? t("progress.stepsAllDone", { count: r.total })
    : r.total === 0 ? t("progress.stepsNone") : t("progress.stepsFraction", { done: r.done, total: r.total });
  return (
    <li className={styles.row}>
      <div className={styles.rowMain}>
        <Link href={href("/projects/" + r.id)} className={styles.link}>{projectLabel(r)} · {r.title}</Link>
        <span className={styles.status}>{t(("projects.status_" + r.status) as "projects.status_planning")}</span>
      </div>
      {r.total > 0 && (
        <div className={styles.bar}>
          <ProgressBar done={r.done} doing={r.doing} blocked={r.blocked} open={r.todo} label={done} />
        </div>
      )}
      <div className={styles.meta}>
        {/* The bar says how far it is (its label says it in words): no count beside it (DESIGN_RULES §9). */}
        {r.total === 0 && <span>{done}</span>}
        {r.stuck > 0 && <span data-hot="true">{t("progress.stepsStuck", { count: r.stuck, days: r.longestStuckDays ?? 0 })}</span>}
        {r.late > 0 && <span data-hot="true">{t("projects.countLate", { count: r.late })}</span>}
      </div>
    </li>
  );
}
