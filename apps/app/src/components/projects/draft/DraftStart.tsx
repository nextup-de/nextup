"use client";
// The last step of the setup: the start, or what it still waits for - a needed step, an approval, the second person at the baseline.
import { useAct, useWorkspace } from "@/components/workspace/contexts";
import type { DraftView } from "@/features/projects/draft";
import type { ReducedProject } from "@/features/projects/types";
import { useLocale, useT } from "@/i18n/client";
import { useSend } from "../parts";
import { ApprovalSteps } from "./ApprovalSteps";
import approvalStyles from "./ApprovalSteps.module.css";
import styles from "./Draft.module.css";
import type { SetupStep } from "./DraftProgress";
import type { DraftApprovals } from "./useDraftApprovals";
import { waitsForName } from "./waitsFor";

type Props = { p: ReducedProject; view: DraftView; lead: boolean; approvals: DraftApprovals; pick: (k: SetupStep) => void };

// What Start needs (features/projects/draft: canStart); template and team are optional.
const NEEDED = ["lead", "goal", "baseline"] as const;

/** The lead's one button, once it can be pressed; before that, the one step still missing (DESIGN_RULES §9). Anyone else reads who starts it. */
function StartButton({ p, view, lead, approvals, pick }: Props) {
  const act = useAct();
  const send = useSend(p);
  const t = useT();
  if (!lead) return <p className={styles.muted} data-testid="draft-starts-by">{t("projectDraft.startByLead", { name: p.lead })}</p>;
  if (view.canStart && view.may.start && !approvals.waits && approvals.missing === null && approvals.broken === null) {
    const start = () => send("project.started", {}, () => act.project.start(p.id));
    return <button type="button" className={`nh-btn nh-btn-primary ${styles.startBtn}`} onClick={start}>{t("projectDraft.startAction")}</button>;
  }
  // The first missing step is the one way on (DESIGN_RULES §9); the stepper shows the rest.
  // A taken baseline that waits for a second person is not missing: the line below names who it waits for.
  const missing = NEEDED.find((k) => view.checklist[k] !== "done" && !(k === "baseline" && view.baselineWaits && p.baseline));
  return missing && (
    <button type="button" className={styles.firstMissing} data-testid="draft-first-missing" onClick={() => pick(missing)}>
      {t("projectDraft.startFirst", { step: t(`projectDraft.progress_${missing}`) })}
    </button>
  );
}

/** What the approvals still hold: a new one to ask for, or a rule nobody can answer. */
function ApprovalHolds({ missing, broken, mayAsk, askMissing }: DraftApprovals) {
  const t = useT();
  return (
    <>
      {missing !== null && (
        <p className={approvalStyles.note} data-tone="hold" data-testid="draft-needs-approval">{t("approvals.needsNewApproval", { list: missing })}</p>
      )}
      {missing !== null && mayAsk && (
        <span className={styles.actionRow}>
          <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" data-testid="draft-ask-approval" onClick={askMissing}>
            {t("approvals.askMissingApproval")}
          </button>
        </span>
      )}
      {broken !== null && (
        <p className={approvalStyles.note} data-tone="hold" data-testid="draft-approver-missing">{t("approvals.approverMissing", { rule: broken })}</p>
      )}
    </>
  );
}

/** The second person at the baseline: their way to it, or for anyone else who it waits for. */
function BaselineHold({ p, view, pick }: Props) {
  const { S } = useWorkspace();
  const t = useT();
  const locale = useLocale();
  if (view.may.confirmBaseline) {
    return (
      <span className={styles.actionRow}>
        <button type="button" className="nh-btn nh-btn-primary nh-btn-sm" data-testid="draft-go-confirm" onClick={() => pick("baseline")}>
          {t("projectResult.baselineConfirm")}
        </button>
      </span>
    );
  }
  if (!view.baselineWaits || !p.baseline) return null;
  const name = waitsForName(p, S, t, locale);
  return <p className={styles.hint} data-testid="draft-baseline-waits">{t("projectDraft.startBaselineWaits", { name })}</p>;
}

export function DraftStart(props: Props) {
  const { p, approvals } = props;
  const t = useT();
  return (
    <>
      <section className={`${styles.section} ${styles.startCard}`} aria-labelledby={"start-" + p.id}>
        <h2 id={"start-" + p.id} className="nh-sr">{t("projectDraft.progress_start")}</h2>
        <StartButton {...props} />
        <ApprovalHolds {...approvals} />
        <BaselineHold {...props} />
      </section>
      {approvals.kase && (
        <section className={styles.section} aria-labelledby={"approvals-" + p.id}>
          <h2 id={"approvals-" + p.id} className={styles.h2}>{t("approvals.title")}</h2>
          <ApprovalSteps kase={approvals.kase} />
        </section>
      )}
    </>
  );
}
