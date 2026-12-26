"use client";
import { useState } from "react";
import { useWorkspace } from "@/components/workspace/contexts";
import { useLocale, useT } from "@/i18n/client";
import { byFolderJob } from "@/lib/utils/folder-actor";
import { lastReadOf } from "./FileStates";
import type { FilesPartProps } from "./types";
import styles from "@/components/files/States.module.css";

/** The site and folders of a SharePoint address, as the popover shows them: the path of the link, readable. */
export function folderPathOf(url: string): string {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean).map((s) => decodeURIComponent(s));
    const rest = parts[0] === "sites" || parts[0] === "teams" ? parts.slice(1) : parts;
    return [u.hostname, ...rest].join(" › ");
  } catch { return url; }
}

/** "3 min ago" from a time and now. */
export function agoText(from: Date, now: Date, locale: string): string {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const min = Math.max(0, Math.round((now.getTime() - from.getTime()) / 60_000));
  return min < 60 ? rtf.format(-min, "minute") : min < 1440 ? rtf.format(-Math.round(min / 60), "hour") : rtf.format(-Math.round(min / 1440), "day");
}

/** The popover of the SharePoint pill (5.1): which folder is connected, how fresh the list is, sync now, change folder and open in SharePoint. */
export function SourcePopover(props: FilesPartProps) {
  return props.state.dialog?.kind === "source" && props.state.folder ? <Open {...props} /> : null;
}

function Open({ state, actions }: FilesPartProps) {
  const t = useT();
  const locale = useLocale();
  const { f } = useWorkspace();
  const { folder, loaded, editor, answer, p } = state;
  // The moment the popover opened stands for the last read.
  const [seen] = useState(() => new Date());
  if (!folder) return null;
  // Who connected the folder and when: the project.linked that named it, read from the project's own log.
  const by = [...p.history].reverse().find((e) => e.type === "project.linked" && e.payload.url === folder.url && !e.payload.stepId);
  const synced = answer !== "loading" && answer.state === "ok" ? t("projectFiles.synced", { ago: agoText(lastReadOf(p.id, state.path) ?? seen, seen, locale) }) : t("projectFiles.outOfDate");

  return <div className={styles.popover} role="dialog" aria-label={t("projectFiles.popoverTitle")} onKeyDown={(e) => { if (e.key === "Escape") actions.closeDialog(); }} data-testid="files-source-popover">
    <h2 className={styles.popTitle}>{t("projectFiles.popoverTitle")}</h2>
    <span className={styles.path}>{folderPathOf(folder.url)}</span>
    <span className={styles.muted}>{synced} · {t("projectFiles.pickerFiles", { count: loaded.filter((r) => !r.isFolder).length })}</span>
    <div className={styles.actions}>
      <button type="button" className="nh-btn nh-btn-secondary nh-btn-sm" onClick={() => { actions.reload(); actions.closeDialog(); }}>{t("projectFiles.syncNow")}</button>
      {editor && <button type="button" className="nh-btn nh-btn-ghost nh-btn-sm" onClick={() => actions.openDialog({ kind: "picker" })}>{t("projectFiles.changeFolderMore")}</button>}
    </div>
    <span className={styles.note}>{by && byFolderJob(by)
      ? t("projectFiles.popoverNoteAuto", { date: f(by.day) })
      : t("projectFiles.popoverNote", { name: by?.actor ?? p.lead, date: f(by?.day ?? folder.day) })}</span>
    <a className={styles.link} href={folder.url} target="_blank" rel="noopener noreferrer">{t("projectFiles.openInSharePoint")} ↗</a>
  </div>;
}
