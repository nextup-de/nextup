"use client";
// Connect a tool by its address or ticket key, for the whole project or one step. The address decides the tool
// when it clearly names one.
import { useState } from "react";
import { useAct } from "@/components/workspace/contexts";
import type { ReducedProject } from "@/features/projects/types";
import { safeUrl, systemFrom, toolName, toolOf, type ToolId } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import { LinkFormActions, LinkStepSelect } from "./LinkFormParts";
import { useSend } from "./parts";
import { placeholder } from "./toolLinks";
import styles from "./Projects.module.css";

export function ToolLinkForm({ p, adding, onDone, onCancel }: { p: ReducedProject; adding: ToolId; onDone: () => void; onCancel: () => void }) {
  const act = useAct();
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
      if (send("project.linked", { system, url: u, key: k }, () => act.project.link(p.id, u, system, k || undefined, stepId || undefined))) onDone();
    }}>
      <div className={styles.formHead}>{t("projects.connectTool", { tool: toolName(toolOf(adding), locale) })}</div>
      <input className={`nh-input ${styles.input}`} value={url} onChange={(e) => setUrl(e.target.value)} placeholder={placeholder(adding)} aria-label={t("projects.linkAddress")} aria-invalid={badUrl ? "true" : undefined} autoFocus />
      {badUrl && <span className="nh-error">{t("projects.onlyHttp")}</span>}
      <span className={styles.inline}>
        <input className={`nh-input ${styles.input} ${styles.grow}`} value={key} onChange={(e) => setKey(e.target.value)} placeholder={t("projects.ticketKeyOptional")} aria-label={t("projects.ticketKey")} />
        {p.steps.length > 0 && <LinkStepSelect p={p} value={stepId} onChange={setStepId} />}
      </span>
      <LinkFormActions submit={t("projects.addLink")} disabled={(!url.trim() && !key.trim()) || badUrl} onCancel={onCancel} />
    </form>
  );
}
