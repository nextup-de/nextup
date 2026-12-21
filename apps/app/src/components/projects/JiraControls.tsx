"use client";
import { useDemo } from "@/components/dashboard/DemoProvider";
import type { ReducedProject } from "@/features/projects/types";
import type { JiraRow } from "@/features/projects/views";
import { useT } from "@/i18n/client";
import { useSend } from "./parts";
import styles from "./Projects.module.css";

/** Under Jira's name: what the sync is doing for this project, and the lead's way to start or stop it. */
export function JiraControls({ p, jira, mayShare }: { p: ReducedProject; jira: JiraRow; mayShare: boolean }) {
  const { act } = useDemo();
  const t = useT();
  const send = useSend(p);
  const share = (on: boolean) => send("project.sync", { system: "jira", on }, () => act.project.sync(p.id, on));
  return (
    <>
      {jira.state === "off" && <div className={styles.hint}>{jira.hint}</div>}
      {jira.state === "ready" && (
        <>
          {mayShare && <span className={styles.actionRow}><button type="button" className="nh-btn nh-btn-primary nh-btn-sm" onClick={() => share(true)}>{jira.send}</button></span>}
          <div className={styles.hint}>{jira.hint}</div>
        </>
      )}
      {jira.state === "synced" && jira.chip && (
        <span className={styles.actionRow}>
          <span className={styles.syncChip} data-tone={jira.chip.tone} role="status">{jira.chip.text}</span>
          {mayShare && <button type="button" className={styles.quietLink} onClick={() => share(false)}>{t("projects.stopSyncing")}</button>}
        </span>
      )}
    </>
  );
}
