"use client";
// The dashboard table's three menus (DashboardView): status (with projects on), filter and sort.
import { useWorkspace } from "@/components/workspace/contexts";
import { useT } from "@/i18n/client";
import { archiveLabel, LIST_STATUSES, type ListStatus } from "@/features/cases/discussion";
import s from "./Overview.module.css";
import { FILTER_LABEL, SORT_LABEL, type DashboardList, type Filter, type Menu, type Sort } from "./dashboardList";

// A count beside a menu label: nothing at 0 (lib/utils/quiet.ts).
const quietCount = (n: number) => (n > 0 ? <span className={s.count}>{n}</span> : null);

type Props = {
  list: DashboardList; menu: Menu; setMenu: (m: Menu) => void;
  status: ListStatus; setStatus: (k: ListStatus) => void;
  filter: Filter; setFilter: (k: Filter) => void;
  sort: Sort; setSort: (k: Sort) => void;
};

export function DashboardMenus({ list, menu, setMenu, status, setStatus, filter, setFilter, sort, setSort }: Props) {
  const t = useT();
  const { locale } = useWorkspace();
  const { split, statusCount, filters, rows, test } = list;
  const statusLabelOf = (k: ListStatus) => (k === "open" ? t("dashboard.archiveOpen") : archiveLabel(k, locale));
  return (
    <div className={s.markRow}>
      {menu && <div className={s.closeMenu} onClick={() => setMenu(null)} aria-hidden="true" />}
      {/* One status menu, where Open | Archive and the archive's outcome chips used to be two rows of controls. */}
      {split && (
        <div className={s.menuAnchor}>
          <button type="button" className={s.toggleFilter} onClick={() => setMenu(menu === "status" ? null : "status")} aria-expanded={menu === "status"} aria-haspopup="menu">
            {statusLabelOf(status)}{quietCount(statusCount(status))}
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
          </button>
          {menu === "status" && (
            <div className={s.menu} data-first="true" role="menu" aria-label={t("dashboard.archiveOpenOrArchived")}>
              {LIST_STATUSES.map((k) => (
                <button key={k} type="button" role="menuitemradio" aria-checked={status === k} className={s.pick} data-on={status === k ? "true" : undefined} onClick={() => { setStatus(k); setMenu(null); }}>
                  <span className={s.label}>{statusLabelOf(k)}</span>
                  {quietCount(statusCount(k))}
                  <span className={s.check}>{status === k ? "✓" : ""}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div className={s.menuAnchor}>
        <button type="button" className={s.toggleFilter} onClick={() => setMenu(menu === "filter" ? null : "filter")} aria-expanded={menu === "filter"} aria-haspopup="menu">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
          {filter === "all" ? t("team.dashFilter") : t(FILTER_LABEL[filter])}
        </button>
        {menu === "filter" && (
          <div className={s.menu} role="menu">
            {filters.map((k) => (
              <button key={k} type="button" role="menuitemradio" aria-checked={filter === k} className={s.pick} data-on={filter === k ? "true" : undefined} onClick={() => { setFilter(k); setMenu(null); }}>
                <span className={s.label}>{t(FILTER_LABEL[k])}</span>
                {quietCount(rows.filter(test[k]).length)}
                <span className={s.check}>{filter === k ? "✓" : ""}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className={s.menuAnchor}>
        <button type="button" className={s.toggleSort} onClick={() => setMenu(menu === "sort" ? null : "sort")} aria-expanded={menu === "sort"} aria-haspopup="menu">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4" /></svg>
          {sort === "move" ? t("team.dashSort") : t(SORT_LABEL[sort])}
        </button>
        {menu === "sort" && (
          <div className={s.menu} role="menu">
            {(["move", "wait"] as const).map((k) => (
              <button key={k} type="button" role="menuitemradio" aria-checked={sort === k} className={s.pick} data-on={sort === k ? "true" : undefined} onClick={() => { setSort(k); setMenu(null); }}>
                <span className={s.label}>{t(SORT_LABEL[k])}</span>
                <span className={s.check}>{sort === k ? "✓" : ""}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
