"use client";
// One tool beside the board: its mark, name and mode, its links (or what it is for), Jira's sync controls,
// and Connect or Add.
import type { ReducedProject } from "@/features/projects/types";
import { connectionsOf, toolName, toolWhat, type JiraRow, type ToolId } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import { JiraControls } from "./JiraControls";
import { shortUrl } from "./toolLinks";
import styles from "./Projects.module.css";

type Connection = ReturnType<typeof connectionsOf>[number];

export function ToolRow({ p, c, jira, mayShare, canAdd, onAdd }: { p: ReducedProject; c: Connection; jira: JiraRow; mayShare: boolean; canAdd: boolean; onAdd: (id: ToolId) => void }) {
  const t = useT();
  const locale = useLocale();
  const stepText = (id: string | null) => (id ? p.steps.find((s) => s.id === id)?.text : undefined);
  const isJira = c.tool.id === "jira";
  // Jira's mode follows the company: "Link" until the admin switches the sync on. Other tools only link.
  const mode = isJira ? jira.label : t("projects.jiraLink");
  return (
    <li className={styles.tool} data-on={c.links.length || c.steps ? "true" : undefined}>
      <span className={styles.toolMark} data-tool={c.tool.id} aria-hidden="true">{c.tool.short}</span>
      <div className={styles.toolBody}>
        <div className={styles.toolName}>
          {toolName(c.tool, locale)}
          <span className={styles.toolMode} data-sync={isJira && jira.state !== "off" ? "true" : undefined}>{mode}</span>
        </div>
        {c.links.length || c.steps ? (
          <div className={styles.toolLinks}>
            {c.links.map((l, k) => {
              const label = l.key || (l.url ? shortUrl(l.url) : t("projects.linkWord"));
              const onStep = stepText(l.stepId);
              return (
                <span key={k} className={styles.toolLink}>
                  {l.url ? <a href={l.url} target="_blank" rel="noreferrer noopener" className={styles.link}>{label}</a> : <span className={styles.strong}>{label}</span>}
                  <span className={styles.muted}>{onStep ? " · " + onStep : " · " + t("projects.theProject")}</span>
                </span>
              );
            })}
            {c.steps > 0 && <span className={styles.hint}>{t("projects.stepsHaveTicket", { count: c.steps, total: p.steps.length })}</span>}
          </div>
        ) : <div className={styles.hint}>{toolWhat(c.tool, locale)}</div>}
        {isJira && <JiraControls p={p} jira={jira} mayShare={mayShare} />}
      </div>
      {canAdd && (
        <button type="button" className={styles.quietLink} onClick={() => onAdd(c.tool.id)} aria-label={c.links.length ? t("projects.addAnotherLinkTo", { tool: toolName(c.tool, locale) }) : t("projects.connectTool", { tool: toolName(c.tool, locale) })}>
          {c.links.length ? t("projects.add") : t("projects.connect")}
        </button>
      )}
    </li>
  );
}
