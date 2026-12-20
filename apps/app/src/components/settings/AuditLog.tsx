"use client";
// The audit log (GDP D13): filters in the address bar, a table of what happened, a read-only drawer per row.
// Nothing here ranks, sorts or counts by person (D2); the total shows only when the server sends one.
// The table is a real <table> with a test id on every row: the data-protection e2e finds rows by their text.
// The row's words come from useAuditText; filters, table and drawer are the Audit* files next to this one.
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Banner, SectionCard } from "@/components/ui/elements";
import { auditSearch, type AuditFilter } from "@/features/audit/view";
import { useT } from "@/i18n/client";
import type { AuditPageData, AuditRowData } from "@/server/actions/settings/audit";
import { AuditDrawer } from "./AuditDrawer";
import { AuditFilters } from "./AuditFilters";
import { AuditTable } from "./AuditTable";
import { SettingsHead } from "./SettingsParts";
import { auditKey as key, useAuditText } from "./useAuditText";
import s from "./settings.module.css";
import styles from "./AuditLog.module.css";

type Props = { slug: string; filter: AuditFilter; data: AuditPageData };

export function AuditLog({ slug, filter, data }: Props) {
  const t = useT();
  const router = useRouter();
  const text = useAuditText(data.names);
  const [open, setOpen] = useState<AuditRowData | null>(null);
  const base = `/${slug}/settings/audit`;
  const go = (next: AuditFilter) => {
    const q = auditSearch(next).toString();
    router.push(q ? `${base}?${q}` : base);
  };
  const change = (patch: Partial<AuditFilter>) => go({ ...filter, ...patch, cursor: undefined });
  const filtered = Boolean(filter.areas || filter.actorKinds || filter.actorUserId || filter.period !== "30d" || filter.cursor);

  let body: ReactNode;
  if (data.error) {
    body = (
      <Banner tone="error" action={<button type="button" className={s.soft} onClick={() => router.refresh()}>{t(key("tryAgain"))}</button>}>
        {t(key("error"))}
      </Banner>
    );
  } else if (data.rows.length === 0) {
    body = (
      <div className={styles.state} data-testid="settings-audit-empty">
        <p className={s.empty}>{t(key(filtered ? "noMatch" : "empty"))}</p>
        {filtered && <button type="button" className={s.soft} onClick={() => go({ period: "30d" })}>{t(key("clearFilters"))}</button>}
      </div>
    );
  } else {
    body = <AuditTable text={text} filter={filter} data={data} show={setOpen} go={go} change={change} />;
  }

  const exportQuery = auditSearch({ ...filter, cursor: undefined }).toString();

  return (
    <div className={s.page}>
      <div className={s.headRow}>
        <SettingsHead title={t(key("navLabel"))} lede={t(key("lead"), { company: data.companyName })} />
        <a className={`${s.soft} ${styles.export}`} data-testid="settings-audit-export" href={`${base}/export${exportQuery ? `?${exportQuery}` : ""}`}>
          {t(key("exportCsv"))}
        </a>
      </div>

      <AuditFilters filter={filter} people={data.people} change={change} />

      <SectionCard name="log">{body}</SectionCard>

      {open && <AuditDrawer key={open.id} text={text} open={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
