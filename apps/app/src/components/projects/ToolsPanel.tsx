"use client";
import { useState } from "react";
import type { ReducedProject } from "@/features/projects/types";
import { connectionsOf, type JiraRow, type ToolId } from "@/features/projects/views";
import { useT } from "@/i18n/client";
import { useRights } from "./parts";
import { JiraLinkForm } from "./JiraLinkForm";
import { ToolLinkForm } from "./ToolLinkForm";
import { ToolRow } from "./ToolRow";
import styles from "./Projects.module.css";

/** The tools the project's work lives in, and a way to connect one. */
export function ToolsPanel({ p, jira }: { p: ReducedProject; jira: JiraRow }) {
  const t = useT();
  const r = useRights(p);
  const rows = connectionsOf(p);
  const on = rows.filter((c) => c.links.length || c.steps);
  const [adding, setAdding] = useState<ToolId | null>(null);
  const [all, setAll] = useState(false);
  // Send to Jira and Stop syncing are the lead's (or a manager's): the same rule the server checks for project.sync.
  const mayShare = r.check("project.sync", { system: "jira", on: true }).ok;
  // The rows shown: every connected tool, and the rest only when asked for (or while one is being added).
  // Jira stays in view once the company's sync is on: Send to Jira is the lead's first move.
  const visible = rows.filter((c) => c.links.length || c.steps || all || adding === c.tool.id || (c.tool.id === "jira" && jira.state !== "off"));

  return (
    <section className={styles.railSection} aria-labelledby={"tools-" + p.id}>
      <div className={styles.panelHead}>
        <h2 id={"tools-" + p.id} className={styles.h3}>{t("projects.toolsTitle")}</h2>
        <span className={styles.muted}>{on.length ? t("projects.toolsConnected", { count: on.length }) : t("projects.toolsNone")}</span>
      </div>
      <ul className={styles.tools}>
        {visible.map((c) => (
          <ToolRow key={c.tool.id} p={p} c={c} jira={jira} mayShare={mayShare} canAdd={r.link && adding !== c.tool.id} onAdd={setAdding} />
        ))}
      </ul>
      {!all && rows.length > visible.length && (
        <button type="button" className={styles.quietLink} onClick={() => setAll(true)}>{on.length ? t("projects.moreTools") : t("projects.showTools")} ({rows.length - visible.length})</button>
      )}
      {r.link && adding === "jira" && jira.canLink && <JiraLinkForm p={p} jira={jira} onDone={() => { setAdding(null); setAll(false); }} />}
      {/* Keyed by the tool: each Connect opens an empty form. */}
      {r.link && adding && !(adding === "jira" && jira.canLink) && (
        <ToolLinkForm key={adding} p={p} adding={adding} onDone={() => { setAdding(null); setAll(false); }} onCancel={() => setAdding(null)} />
      )}
      <p className={styles.hint}>
        {(jira.state === "off" ? t("projects.toolsHintOff") : t("projects.toolsHintOn")) + " " + t("projects.toolsHintOthers")}
      </p>
    </section>
  );
}
