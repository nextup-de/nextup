"use client";
import type { PlanDraft } from "@/features/agent/types";
import { useT } from "@/i18n/client";
import styles from "./CasePlanPanel.module.css";

/** The latest planning draft, labelled AI: template, steps, team, metric, effort, risks and approvals. */
export function CasePlanDraft({ draft }: { draft: PlanDraft }) {
  const t = useT();
  return (
    <div className={styles.draft} data-testid="plan-draft">
      <span className={styles.ai}>{t("projectAgent.aiLabel")}</span>
      <h3 className={styles.title}>{t("projectAgent.planTitle")}</h3>
      {draft.template && (
        <p className={styles.row}><b>{t("projectAgent.planTemplate")}</b> {draft.template}{draft.templateWhy ? ` · ${draft.templateWhy}` : ""}</p>
      )}
      {draft.steps.length > 0 && (
        <div className={styles.row}><b>{t("projectAgent.planSteps")}</b>
          <ol className={styles.list}>{draft.steps.map((s, i) => <li key={i}>{s.title}{s.role ? ` (${s.role})` : ""}</li>)}</ol>
        </div>
      )}
      {draft.teamRoles.length > 0 && <p className={styles.row}><b>{t("projectAgent.planTeam")}</b> {draft.teamRoles.join(", ")}</p>}
      {draft.metric && (
        <p className={styles.row}><b>{t("projectAgent.planMetric")}</b> {draft.metric.name}{draft.metric.unit ? ` (${draft.metric.unit})` : ""}
          {draft.metric.target !== null ? ` · ${t("projectAgent.planTarget")} ${draft.metric.target}` : ""}</p>
      )}
      <p className={styles.row}>{t("projectAgent.planEffort", { min: draft.effort.minDays, max: draft.effort.maxDays })}</p>
      {draft.risks.length > 0 && <div className={styles.row}><b>{t("projectAgent.planRisks")}</b><ul className={styles.list}>{draft.risks.map((r, i) => <li key={i}>{r}</li>)}</ul></div>}
      {draft.approvals.length > 0 && <div className={styles.row}><b>{t("projectAgent.planApprovals")}</b><ul className={styles.list}>{draft.approvals.map((r, i) => <li key={i}>{r}</li>)}</ul></div>}
    </div>
  );
}
