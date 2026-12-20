"use client";
// The audit log's table (a real <table> with a test id on every row: the data-protection e2e finds rows by
// their text), the pager and the note on older entries. The total shows only when the server sends one.
import { useRouter } from "next/navigation";
import { shortChanges, type AuditFilter } from "@/features/audit/view";
import { useFormat, useT } from "@/i18n/client";
import type { AuditPageData, AuditRowData } from "@/server/actions/settings/audit";
import { AuditActor } from "./AuditActor";
import { auditKey as key, type AuditText } from "./useAuditText";
import s from "./settings.module.css";
import styles from "./AuditLog.module.css";

type Props = {
  text: AuditText; filter: AuditFilter; data: AuditPageData; show: (r: AuditRowData) => void;
  go: (next: AuditFilter) => void; change: (patch: Partial<AuditFilter>) => void;
};

export function AuditTable({ text, filter, data, show, go, change }: Props) {
  const t = useT();
  const f = useFormat();
  const router = useRouter();
  const { action, target, value } = text;
  return (
    <>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>{t(key("colWhen"))}</th><th>{t(key("colBy"))}</th><th>{t(key("colAction"))}</th><th>{t(key("colTarget"))}</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((r) => {
            const short = shortChanges(r.changes);
            return (
              <tr key={r.id} className={styles.row} data-testid="settings-audit-row" onClick={() => show(r)}>
                <td data-label={t(key("colWhen"))}>
                  <button type="button" className={styles.rowButton} onClick={(e) => { e.stopPropagation(); show(r); }}>
                    {f.date(r.at, "dateTime")}
                  </button>
                </td>
                <td data-label={t(key("colBy"))}><AuditActor text={text} row={r} /></td>
                <td data-label={t(key("colAction"))}>
                  <span>
                    {action(r)}
                    {short && (
                      <span className={styles.sub}>
                        {short.map((c) => `${c.field}: ${value(c.before, c.after, "before") || "–"} → ${value(c.before, c.after, "after") || "–"}`).join(" · ")}
                      </span>
                    )}
                  </span>
                </td>
                <td data-label={t(key("colTarget"))}>{target(r)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className={styles.pager}>
        <span>{data.total !== null ? t(key("total"), { count: data.total }) : ""}</span>
        <span className={styles.buttons}>
          <button type="button" className={s.soft} disabled={!filter.cursor} onClick={() => (window.history.length > 1 ? router.back() : change({}))}>
            {t(key("newer"))}
          </button>
          <button type="button" className={s.soft} disabled={!data.next} onClick={() => go({ ...filter, cursor: data.next ?? undefined })}>
            {t(key("older"))}
          </button>
        </span>
      </div>
      <p className={s.cardHint}>{t(key("olderDeleted"))}</p>
    </>
  );
}
