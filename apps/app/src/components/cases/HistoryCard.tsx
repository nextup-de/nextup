"use client";
import { useState } from "react";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { useRelatedCase } from "@/components/cases/useRelatedCase";
import { approverName } from "@/features/approvals/approvers";
import { stepLabel } from "@/features/approvals/steps";
import { actorLabel } from "@/features/cases/actor-label";
import type { CaseEvent } from "@/features/cases/events";
import type { ReducedCase } from "@/features/cases/reducer";
import { timelineSentence, type TimelineFacts } from "@/features/cases/timeline";
import { useT } from "@/i18n/client";
import { formatEuro } from "@/i18n/format";
import { avatarTone } from "@/lib/avatar";
import { CompareDialog } from "./CompareDialog";
import styles from "./IdeaSide.module.css";
import { faceInitials } from "@/lib/utils/format";

/** Each version with the event that made it: raised is v1, every revision the next. */
function versionOf(c: ReducedCase): (e: CaseEvent) => number | null {
  const ids = c.history.filter((e) => e.type === "case.revised").map((e) => e.id);
  return (e) => (e.type === "case.raised" ? 1 : e.type === "case.revised" ? (ids.indexOf(e.id) >= 0 ? ids.indexOf(e.id) + 2 : null) : null);
}

export function HistoryCard({ c, flat = false }: { c: ReducedCase; flat?: boolean }) {
  const { S, f, tenant, locale } = useWorkspace();
  const { me } = useViewer();
  const t = useT();
  const related = useRelatedCase();
  const [compare, setCompare] = useState<number | null>(null);
  // What happened stays folded (DESIGN_RULES §9): the latest line shows, the rest opens with "All n".
  const [all, setAll] = useState(false);
  const approver: TimelineFacts["approver"] = (step) => (step.userId !== undefined ? approverName(S.seats, step.userId) : "") || stepLabel(step, S.approvals, S.approvals.roles).name;
  const facts: TimelineFacts = {
    labels: tenant.actorLabels,
    other: (id) => (id ? related.ofCase(id) : null),
    money: (eur) => formatEuro(locale, eur),
    approver,
    answeredStep: (runId, stepId) => {
      const step = [c.approvals, ...c.approvalRuns].find((r) => r !== null && r.runId === runId)?.steps.find((s) => s.id === stepId);
      return step ? approver(step) : "";
    },
  };
  const vOf = versionOf(c);
  const current = c.versions.length;
  const rows = [...c.history].reverse();
  // A case from the seed has no raise event: its first row is built from the case, so the history always starts with v1.
  const raisedRow = c.history.some((e) => e.type === "case.raised") ? null : { by: c.from, mine: me.userId !== null && c.fromUserId === me.userId, day: c.raisedDay };
  return (
    <section className={`${styles.card} ${styles.history}`} aria-label={t("inbox.sideHistoryTitle")} data-testid="idea-history" data-flat={flat || undefined}>
      <h2 className={`${styles.title} ${styles.historyTitle}`}>{t("inbox.sideHistoryTitle")}</h2>
      <ol className={styles.rows}>
        {rows.map((e, k) => {
          const label = actorLabel(e, tenant.actorLabels);
          const mine = me.userId !== null && e.actorUserId === me.userId;
          const sentence = timelineSentence(e, t, facts);
          const rest = sentence.startsWith(label) ? sentence.slice(label.length) : null;
          const v = vOf(e);
          return (
            <li key={e.id} className={styles.row} hidden={!all && k > 0} data-compare={v !== null && v > 1 && compare === v ? "true" : undefined}>
              <span className={styles.avatar} data-avatar={avatarTone(label)} aria-hidden="true">{faceInitials(label)}</span>
              <span className={styles.rowMain}>
                <span className={styles.rowText}>{rest !== null ? <><b>{mine ? t("inbox.sideYou") : label}</b>{rest}</> : sentence}</span>
                <span className={styles.rowWhen}>{f(e.day)}{v !== null ? " · " + (v === current ? t("inbox.sideVersionCurrent", { v }) : "v" + v) : ""}</span>
              </span>
              {v !== null && v > 1 && <button type="button" className={styles.compare} onClick={() => setCompare(v)} data-testid="idea-compare">{t("inbox.sideCompare")}</button>}
            </li>
          );
        })}
        {raisedRow && (
          <li className={styles.row} hidden={!all && rows.length > 0}>
            <span className={styles.avatar} data-avatar={avatarTone(raisedRow.by)} aria-hidden="true">{faceInitials(raisedRow.by)}</span>
            <span className={styles.rowMain}>
              <span className={styles.rowText}><b>{raisedRow.mine ? t("inbox.sideYou") : raisedRow.by}</b> {t("inbox.sideRaised")}</span>
              <span className={styles.rowWhen}>{f(raisedRow.day)} · {current === 1 ? t("inbox.sideVersionCurrent", { v: 1 }) : "v1"}</span>
            </span>
          </li>
        )}
      </ol>
      {!all && rows.length + (raisedRow ? 1 : 0) > 1 && (
        <button type="button" className={styles.compare} onClick={() => setAll(true)} data-testid="idea-history-all">{t("inbox.sideHistoryAll", { n: rows.length + (raisedRow ? 1 : 0) })}</button>
      )}
      {compare !== null && <CompareDialog c={c} from={compare - 1} onClose={() => setCompare(null)} />}
    </section>
  );
}
