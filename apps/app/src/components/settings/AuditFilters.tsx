"use client";
// The audit log's filters: period, areas, kinds of actor and one person. They live in the address bar.
import { ACTOR_KINDS, AUDIT_AREAS } from "@/features/audit";
import { AUDIT_PERIODS, actorLabelKey, type AuditFilter, type AuditPeriod } from "@/features/audit/view";
import { useT } from "@/i18n/client";
import type { AuditPageData } from "@/server/actions/settings/audit";
import { auditKey as key } from "./useAuditText";
import s from "./settings.module.css";
import styles from "./AuditLog.module.css";

type Props = { filter: AuditFilter; people: AuditPageData["people"]; change: (patch: Partial<AuditFilter>) => void };

const toggle = <T extends string>(list: T[] | undefined, v: T, on: boolean): T[] | undefined => {
  const next = on ? [...(list ?? []), v] : (list ?? []).filter((x) => x !== v);
  return next.length ? next : undefined;
};

export function AuditFilters({ filter, people, change }: Props) {
  const t = useT();
  return (
    <div className={styles.filters}>
      <label className={styles.filter}>
        <span className={s.subLabel}>{t(key("filterPeriod"))}</span>
        <select className={s.input} data-testid="settings-audit-filter-period" value={filter.period} onChange={(e) => change({ period: e.target.value as AuditPeriod })}>
          {AUDIT_PERIODS.map((p) => <option key={p} value={p}>{t(key(`period_${p}`))}</option>)}
        </select>
      </label>
      <details className={styles.group} data-testid="settings-audit-filter-area">
        <summary className={s.soft}>{t(key("filterArea"))}{filter.areas ? ` (${filter.areas.length})` : ""}</summary>
        <div className={styles.checks}>
          {AUDIT_AREAS.map((a) => (
            <label key={a}>
              <input type="checkbox" checked={filter.areas?.includes(a) ?? false} onChange={(e) => change({ areas: toggle(filter.areas, a, e.target.checked) })} />
              {t(key(`area_${a}`))}
            </label>
          ))}
        </div>
      </details>
      <details className={styles.group} data-testid="settings-audit-filter-actor">
        <summary className={s.soft}>{t(key("filterActor"))}{filter.actorKinds ? ` (${filter.actorKinds.length})` : ""}</summary>
        <div className={styles.checks}>
          {ACTOR_KINDS.map((k) => (
            <label key={k}>
              <input type="checkbox" checked={filter.actorKinds?.includes(k) ?? false} onChange={(e) => change({ actorKinds: toggle(filter.actorKinds, k, e.target.checked) })} />
              {t(key(actorLabelKey({ actorKind: k })))}
            </label>
          ))}
        </div>
      </details>
      <label className={styles.filter}>
        <span className={s.subLabel}>{t(key("filterPerson"))}</span>
        <select className={s.input} data-testid="settings-audit-filter-person" value={filter.actorUserId ?? ""} onChange={(e) => change({ actorUserId: e.target.value || undefined })}>
          <option value="">{t(key("personAny"))}</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
    </div>
  );
}
