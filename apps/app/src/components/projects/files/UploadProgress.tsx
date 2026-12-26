"use client";
import { useSyncExternalStore } from "react";
import { cancelUpload } from "@/components/projects/files/uploadRun";
import { uploadQueue } from "@/features/files/upload";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import { formatSize } from "@/components/files/fileWords";
import type { FilesPartProps } from "./types";
import styles from "./Upload.module.css";

const whyFailed = (error: string | null): MessageKey =>
  error === "no-access" ? "projectFiles.uploadWhyNoAccess" : error === "not-connected" ? "projectFiles.uploadWhyNotConnected"
    : error === "read-only" ? "projectFiles.uploadWhyReadOnly" : "projectFiles.uploadWhyOffline";

/** The files on their way into the open folder (3.4): progress per file, Cancel for a file that has not finished. */
export function UploadProgress({ state }: FilesPartProps) {
  const t = useT();
  const items = useSyncExternalStore(uploadQueue.subscribe, uploadQueue.snapshot, uploadQueue.snapshot);
  const path = state.path.join("/");
  const rows = items.filter((item) => item.path === path && (item.state === "waiting" || item.state === "uploading" || item.state === "failed"));
  return <div data-testid="files-upload-progress">
    {rows.length > 0 && <ul className={styles.rows}>{rows.map((item) => <li key={item.id} className={styles.row} data-state={item.state}>
      <div className={styles.rowText}>
        <span className={styles.name}>{item.name}</span>
        <span className={styles.line}>{item.state === "uploading" ? t("projectFiles.uploadingLine", { sent: formatSize(item.sent), total: formatSize(item.size) })
          : item.state === "waiting" ? t("projectFiles.uploadWaitingLine", { total: formatSize(item.size) })
          : t("projectFiles.uploadFailed", { why: t(whyFailed(item.error)) })}</span>
        {item.state === "uploading" && <progress className={styles.bar} max={item.size || 1} value={item.sent} aria-label={item.name} />}
      </div>
      {item.state === "failed"
        ? <button type="button" className={styles.cancel} onClick={() => uploadQueue.clearFinished()}>{t("projectFiles.uploadDismiss")}</button>
        : <button type="button" className={styles.cancel} onClick={() => cancelUpload(item.id)}>{t("projectFiles.uploadCancel")}</button>}
    </li>)}</ul>}
  </div>;
}
