"use client";
// What happened to a case: one line that opens (DESIGN_RULES §9), its last day beside it, then the timeline built from
// the event log.
import { useDemo } from "@/components/dashboard/DemoProvider";
import { Fold, SectionCard } from "@/components/ui/elements";
import { useRelatedCase } from "@/components/cases/useRelatedCase";
import { approverName } from "@/features/approvals/approvers";
import { stepLabel } from "@/features/approvals/steps";
import type { ReducedCase } from "@/features/cases/reducer";
import { timelineSentence, type TimelineFacts } from "@/features/cases/timeline";
import { useT } from "@/i18n/client";
import { formatEuro } from "@/i18n/format";
import styles from "./CaseDetailView.module.css";

export function CaseHistory({ c }: { c: ReducedCase }) {
  const ctx = useDemo();
  const related = useRelatedCase();
  const { S, f, tenant } = ctx;
  const t = useT();
  const P = ctx.seed.promiseDays;
  // What the timeline's sentences name beyond the event itself: another case's title, euros, and approvers by their role or council.
  // A named approver (decisions A to D) by their name.
  const approver: TimelineFacts["approver"] = (step) => (step.userId !== undefined ? approverName(S.seats, step.userId) : "") || stepLabel(step, S.approvals, S.approvals.roles).name;
  const facts: TimelineFacts = {
    labels: tenant.actorLabels,
    other: (id) => (id ? related.ofCase(id) : null),
    money: (eur) => formatEuro(ctx.locale, eur),
    approver,
    answeredStep: (runId, stepId) => {
      const step = [c.approvals, ...c.approvalRuns].find((r) => r !== null && r.runId === runId)?.steps.find((s) => s.id === stepId);
      return step ? approver(step) : "";
    },
  };
  return (
    <SectionCard name="what-happened">
      <Fold summary={t("dashboard.detailWhatHappened")} meta={c.history.length > 0 ? f(c.history[c.history.length - 1].day) : undefined} name="what-happened">
      <ol className={styles.timeline}>
        {c.history.map((e) => (
          <li key={e.id} className={styles.event}>
            <span className={styles.dot} data-seed={e.seed ? "true" : undefined} />
            <div className={styles.eventBody}>
              <div className={styles.eventText}>{timelineSentence(e, t, facts)}</div>
              <div className={styles.eventWhen}>{f(e.day)}</div>
            </div>
          </li>
        ))}
        {c.escalated && (
          <li className={styles.event}>
            <span className={styles.dot} data-tone="accent" />
            <div className={styles.eventBody}>
              <div className={styles.eventText}>{t("dashboard.detailPastPromiseEscalated", { n: P, to: c.escalated.to })}</div>
              <div className={styles.eventWhen}>{f(c.escalated.day)}</div>
            </div>
          </li>
        )}
      </ol>
      </Fold>
    </SectionCard>
  );
}
