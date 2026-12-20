"use client";
// The read-only drawer of one audit entry: when, by whom, from where, on what, each changed field before and
// after, and the entry's id to copy.
import { useState } from "react";
import { EditDrawer } from "@/components/ui/elements";
import { changeEntries } from "@/features/audit/view";
import { useFormat, useT } from "@/i18n/client";
import type { AuditRowData } from "@/server/actions/settings/audit";
import { AuditActor } from "./AuditActor";
import { auditKey as key, type AuditText } from "./useAuditText";
import s from "./settings.module.css";
import styles from "./AuditLog.module.css";

export function AuditDrawer({ text, open, onClose }: { text: AuditText; open: AuditRowData; onClose: () => void }) {
  const t = useT();
  const f = useFormat();
  const [copied, setCopied] = useState(false);
  const { action, target, value } = text;
  const openChanges = changeEntries(open.changes);
  const copy = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <EditDrawer
      title={action(open)}
      closeLabel={t("common.close")}
      onClose={onClose}
      testId="settings-audit-drawer"
      foot={
        <>
          <span className={styles.entry}>{t(key("entry"))} <span className={s.mono}>{open.id}</span></span>
          <button type="button" className={s.soft} onClick={() => copy(open.id)}>{copied ? t(key("copied")) : t(key("copyId"))}</button>
          <button type="button" className={s.save} onClick={onClose}>{t("common.close")}</button>
        </>
      }
    >
      <dl className={`${s.well} ${styles.facts}`}>
        <div className={s.wellRow}><dt>{t(key("drawerWhen"))}</dt><dd>{f.date(open.at, "dateTime")}</dd></div>
        <div className={s.wellRow}><dt>{t(key("drawerBy"))}</dt><dd><AuditActor text={text} row={open} /></dd></div>
        <div className={s.wellRow}><dt>{t(key("drawerWhere"))}</dt><dd>{t(key(`source_${open.source}`))}</dd></div>
        <div className={s.wellRow}><dt>{t(key("drawerTarget"))}</dt><dd>{target(open)}</dd></div>
      </dl>
      <h3 className={s.subLabel}>{t(key("drawerChanges"))}</h3>
      {openChanges.length === 0 ? (
        <p className={s.empty}>{t(key("drawerNoChanges"))}</p>
      ) : (
        <table className={styles.changes}>
          <thead><tr><th>{t(key("fieldCol"))}</th><th>{t(key("beforeCol"))}</th><th>{t(key("afterCol"))}</th></tr></thead>
          <tbody>
            {openChanges.map((c) => (
              <tr key={c.field}>
                <td>{c.field}</td><td>{value(c.before, c.after, "before")}</td><td>{value(c.before, c.after, "after")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </EditDrawer>
  );
}
