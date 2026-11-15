"use client";
import { useEffect, useRef } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import type { CheckState, ReviewerState } from "@/features/github/types";
import type { PullRow } from "@/features/github/dev-view";
import panel from "../steps/panel/Panel.module.css";
import styles from "./Dev.module.css";

const GROUP_LABEL: Record<PullRow["state"], MessageKey> = {
  review: "projectDev.groupReview", failing: "projectDev.groupFailing", draft: "projectDev.groupDraft", merged: "projectDev.groupMerged", closed: "projectDev.groupMerged",
};
const REVIEW_LABEL: Record<ReviewerState, MessageKey> = {
  approved: "projectDev.approved", waiting: "projectDev.waiting", changes: "projectDev.changes", unknown: "projectDev.reviewUnknown",
};
const CHECK_TONE: Record<CheckState, string | undefined> = { passed: styles.ok, failed: styles.bad, running: undefined, unknown: undefined };

type Props = { pull: PullRow; onClose: () => void; onOpenStep: (stepId: string) => void };

/** A pull request's side panel (frame 2JMH-2). Esc and × close it. A pull that matches several steps offers a chooser, never a guess (D13). */
export function PullPanel({ pull, onClose, onOpenStep }: Props) {
  const t = useT();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { closeRef.current?.focus(); }, []);
  const checkText = (c: PullRow["checks"][number]): string =>
    c.state === "passed" ? t("projectDev.checkPassed", { ago: c.ago }) : c.state === "failed" ? t("projectDev.checkFailed", { ago: c.ago })
      : c.state === "running" ? t("projectDev.checkRunning") : t("projectDev.checkUnknown");
  return <>
    <button type="button" className={panel.scrim} onClick={onClose} aria-label="×" tabIndex={-1} />
    <aside className={panel.panel} role="dialog" aria-modal="true" aria-label={t("projectDev.panelTitle", { number: pull.number })} onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <header className={panel.head}>
        <span className={panel.project}>{t("projectDev.panelTitle", { number: pull.number })}</span>
        <a className={panel.link} href={pull.url} target="_blank" rel="noopener noreferrer">{t("projectDev.openInGithub")} ↗</a>
        <button type="button" ref={closeRef} className={panel.icon} onClick={onClose} aria-label="×">×</button>
      </header>
      <div className={panel.body}>
        <h2 className={panel.title}>{pull.title}</h2>
        <dl className={panel.fields}>
          <div className={panel.field}><dt className={panel.label}>{t("projectDev.state")}</dt><dd><span className={styles.state} data-state={pull.state}>{t(GROUP_LABEL[pull.state])}</span></dd></div>
          <div className={panel.field}><dt className={panel.label}>{t("projectDev.author")}</dt><dd>{pull.author}</dd></div>
          <div className={panel.field}><dt className={panel.label}>{t("projectDev.branch")}</dt><dd className={styles.mono}>{pull.branch} → {pull.base}</dd></div>
          <div className={panel.field}><dt className={panel.label}>{t("projectDev.step")}</dt><dd>
            {pull.stepId && pull.stepKey ? <span className={panel.row}><span className={panel.key}>{pull.stepKey}</span><button type="button" className={panel.link} onClick={() => onOpenStep(pull.stepId as string)}>{t("projectDev.openStep")} →</button></span>
              : pull.candidates.length > 1 ? <span className={panel.row} role="group" aria-label={t("projectDev.chooseStep")}>{pull.candidates.map((c) => <button type="button" key={c.stepId} className={styles.chip} onClick={() => onOpenStep(c.stepId)}>{c.stepKey}</button>)}</span>
                : "–"}
          </dd></div>
        </dl>
        {pull.checks.length > 0 && <section className={panel.section}>
          <h3>{t("projectDev.checks")}</h3>
          {pull.checks.map((c) => <div key={c.name} className={styles.check}><span><span className={styles.dot} aria-hidden="true" data-state={c.state} />{c.name}</span><span className={CHECK_TONE[c.state]}>{checkText(c)}</span></div>)}
        </section>}
        {(pull.reviewers.length > 0 || pull.approvals > 0) && <section className={panel.section}>
          <h3>{t("projectDev.reviewers")}</h3>
          {pull.reviewers.map((r) => <div key={r.name} className={styles.check}><span>{r.name}</span><span className={r.state === "approved" ? styles.ok : undefined}>{t(REVIEW_LABEL[r.state])}</span></div>)}
          <p className={styles.hintText}>{t("projectDev.approvalsSeen", { count: pull.approvals })}</p>
        </section>}
      </div>
    </aside>
  </>;
}
