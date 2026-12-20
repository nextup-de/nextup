"use client";
// Connect a tool by its address or ticket key, for the whole project or one step. The address decides the tool
// when it clearly names one.
import { useState } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import type { ReducedProject } from "@/features/projects/types";
import { safeUrl, systemFrom, toolName, toolOf, type ToolId } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import { useSend } from "./parts";
import { placeholder } from "./toolLinks";
import styles from "./Projects.module.css";

export function ToolLinkForm({ p, adding, onDone, onCancel }: { p: ReducedProject; adding: ToolId; onDone: () => void; onCancel: () => void }) {
  const { act } = useDemo();
  const t = useT();
  const locale = useLocale();
  const send = useSend(p);
  const [url, setUrl] = useState("");
  const [key, setKey] = useState("");
  const [stepId, setStepId] = useState("");
  const badUrl = url.trim() !== "" && !safeUrl(url);
  return (
    <form className={styles.form} aria-label={t("projects.connectTool", { tool: toolName(toolOf(adding), locale) })} onSubmit={(e) => {
      e.preventDefault();
      if (badUrl) return;
      const k = key.trim();
      const u = url.trim();
      // The address decides the tool when it clearly names one; else the row it was added from.
      const system = u && systemFrom(u, k) !== "url" ? systemFrom(u, k) : adding;
      if (send("project.linked", { url: u, key: k }, () => act.project.link(p.id, u, system, k || undefined, stepId || undefined))) onDone();
    }}>
      <div className={styles.formHead}>{t("projects.connectTool", { tool: toolName(toolOf(adding), locale) })}</div>
      <input className={`nh-input ${styles.input}`} value={url} onChange={(e) => setUrl(e.target.value)} placeholder={placeholder(adding)} aria-label={t("projects.linkAddress")} aria-invalid={badUrl ? "true" : undefined} autoFocus />
      {badUrl && <span className="nh-error">{t("projects.onlyHttp")}</span>}
      <span className={styles.inline}>
        <input className={`nh-input ${styles.input} ${styles.grow}`} value={key} onChange={(e) => setKey(e.target.value)} placeholder={t("projects.ticketKeyOptional")} aria-label={t("projects.ticketKey")} />
        {p.steps.length > 0 && (
          <select className={`nh-input nh-select ${styles.input} ${styles.grow}`} value={stepId} onChange={(e) => setStepId(e.target.value)} aria-label={t("projects.forWhichStep")}>
            <option value="">{t("projects.wholeProject")}</option>
            {p.steps.map((s) => <option key={s.id} value={s.id}>{s.text}</option>)}
          </select>
        )}
      </span>
      <span className={styles.actionRow}>
        <button type="submit" className="nh-btn nh-btn-ghost nh-btn-sm" disabled={(!url.trim() && !key.trim()) || badUrl}>{t("projects.addLink")}</button>
        <button type="button" className={styles.quiet} onClick={onCancel}>{t("common.cancel")}</button>
      </span>
    </form>
  );
}
