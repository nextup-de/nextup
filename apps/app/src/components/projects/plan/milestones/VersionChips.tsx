"use client";
import type { Milestone } from "@/features/projects/types";
import type { T } from "@/i18n";
import { useT } from "@/i18n/client";
import styles from "./Milestones.module.css";

/**
 * The milestone's Jira version: a link while it exists, 'waiting' only for one NextUp will create, and the write's own state. An
 * imported one is read-only and never waits.
 */
export function VersionChips({ m }: { m: Milestone }) {
  const t = useT();
  const ext = m.external ?? null;
  const write = m.sync ?? null;
  return <>
    {ext && (
      <a className={styles.version} data-mode={ext.mode} href={ext.url} target="_blank" rel="noopener noreferrer"
        aria-label={`${t("projectJsy.versionOpen")}: ${m.title}`} title={t(ext.mode === "imported" ? "projectJsy.importedHint" : "projectJsy.versionOpen")}>
        {t("projectJsy.versionChip", { key: ext.key })}
      </a>
    )}
    {!ext && !write && <span className={styles.version} data-waiting title={t("projectJsy.versionWaitingTitle")}>{t("projectJsy.versionWaiting")}</span>}
    {write?.state === "pending" && (
      <span className={styles.version} data-waiting title={t(write.why === "cap" ? "projectJsy.writePendingCap" : "projectJsy.writePendingTitle")}>
        {t("projectJsy.writePending")}
      </span>
    )}
    {write?.state === "failed" && (
      <span className={styles.version} data-problem title={t("projectJsy.writeFailedTitle", { why: whyText(t, write.why) })}>
        {t("projectJsy.writeFailed")}
      </span>
    )}
  </>;
}

/** The sync stores a code (server/jira/round.ts); older marks may carry plain text, shown as it is. */
function whyText(t: T, why: string | undefined): string {
  if (why === "permission") return t("projectJsy.writeWhyPermission");
  if (why === "refused") return t("projectJsy.writeWhyRefused");
  if (why === "owner") return t("projectJsy.writeWhyOwner");
  return why ?? "";
}
