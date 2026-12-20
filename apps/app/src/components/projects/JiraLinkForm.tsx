"use client";
import { useState } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { isIssueKey, jiraIssueUrl } from "@/features/integrations/jira/settings";
import type { ReducedProject } from "@/features/projects/types";
import type { JiraRow } from "@/features/projects/views";
import { useT } from "@/i18n/client";
import { useSend } from "./parts";
import styles from "./Projects.module.css";

/** Link an existing Jira issue to a step (or the project): its key and the step, the address built from the site's. */
export function JiraLinkForm({ p, jira, onDone }: { p: ReducedProject; jira: JiraRow; onDone: () => void }) {
  const { act } = useDemo();
  const t = useT();
  const send = useSend(p);
  const [key, setKey] = useState("");
  const [stepId, setStepId] = useState("");
  const k = key.trim().toUpperCase();
  const bad = k !== "" && !isIssueKey(k);
  const siteUrl = jira.siteUrl ?? "";
  const example = (jira.projectKey ?? "NUP") + "-12";
  return (
    <form className={styles.form} aria-label={t("projects.linkJiraIssueLabel")} onSubmit={(e) => {
      e.preventDefault();
      if (!isIssueKey(k)) return;
      const url = jiraIssueUrl({ siteUrl }, k);
      if (send("project.linked", { system: "jira", key: k, url, stepId: stepId || undefined }, () => act.project.link(p.id, url, "jira", k, stepId || undefined))) onDone();
    }}>
      <div className={styles.formHead}>{t("projects.linkJiraIssue")}</div>
      <span className={styles.inline}>
        <input className={`nh-input ${styles.input} ${styles.grow}`} value={key} onChange={(e) => setKey(e.target.value)} placeholder={t("projects.issueKeyPlaceholder", { example })} aria-label={t("projects.jiraIssueKey")} aria-invalid={bad ? "true" : undefined} autoFocus />
        <select className={`nh-input nh-select ${styles.input} ${styles.grow}`} value={stepId} onChange={(e) => setStepId(e.target.value)} aria-label={t("projects.forWhichStep")}>
          <option value="">{t("projects.wholeProject")}</option>
          {p.steps.map((s) => <option key={s.id} value={s.id}>{s.text}</option>)}
        </select>
      </span>
      {bad && <span className="nh-error">{t("projects.jiraKeyLooksLike", { example })}</span>}
      <span className={styles.hint}>{t("projects.stepTakesStatus")}</span>
      <span className={styles.actionRow}>
        <button type="submit" className="nh-btn nh-btn-ghost nh-btn-sm" disabled={!isIssueKey(k)}>{t("projects.linkIssue")}</button>
        <button type="button" className={styles.quiet} onClick={onDone}>{t("common.cancel")}</button>
      </span>
    </form>
  );
}
