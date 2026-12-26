"use client";
import { useEffect, useRef, useState } from "react";
import type { FileFilter, SortField } from "@/features/files/view";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import { BreadcrumbTrail } from "./Breadcrumb";
import type { FilesPartProps, ViewMode } from "./types";
import styles from "@/components/files/List.module.css";

const VIEW_KEY = "nh.filesView";
const LIST_ICON = (
  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <path d="M3 4.5H13M3 8H13M3 11.5H13" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);
const GRID_ICON = (
  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.4">
    <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" /><rect x="9" y="2.5" width="4.5" height="4.5" rx="1" />
    <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" /><rect x="9" y="9" width="4.5" height="4.5" rx="1" />
  </svg>
);
const SEARCH_ICON = (
  <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
    <path d="M20 20l-3.5-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);
const FILTER_ICON = (
  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <path d="M2.5 4h11M4.5 8h7M6.5 12h3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);
const CHEVRON = (
  <svg className={styles.chevron} width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
    <path d="M2.5 4l2.5 2.5L7.5 4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

const VIEW_ICON: Record<ViewMode, React.ReactNode> = { list: LIST_ICON, grid: GRID_ICON };
const VIEW_LABEL: Record<ViewMode, MessageKey> = { list: "projectFiles.viewList", grid: "projectFiles.viewGrid" };
const FILTER_LABEL: Record<FileFilter, MessageKey> = {
  all: "projectFiles.filterAll", linked: "projectFiles.filterLinked", sheet: "projectFiles.filterSheet", pdf: "projectFiles.filterPdf",
  doc: "projectFiles.filterDoc", image: "projectFiles.filterImage",
};
const SORT_LABEL: Record<SortField, MessageKey> = {
  name: "projectFiles.sortName", changed: "projectFiles.sortChanged", size: "projectFiles.sortSize",
};
const TYPES = ["sheet", "pdf", "doc", "image"] as const;

/** One choice of the menu; the chosen one is checked. */
function Choice({ on, onChoose, children }: { on: boolean; onChoose: () => void; children: React.ReactNode }) {
  return <button type="button" role="menuitemradio" aria-checked={on} onClick={onChoose}>{children}</button>;
}

/** What to show, of which type, sorted by what. A second click on the sort field turns the order round. */
function FilterMenu({ state, actions, close }: FilesPartProps & { close: () => void }) {
  const t = useT();
  const { filter, sort } = state;
  const filterChoice = (value: FileFilter) => (
    <Choice key={value} on={filter === value} onChoose={() => { actions.setFilter(value); close(); }}>{t(FILTER_LABEL[value])}</Choice>
  );
  const sortBy = (field: SortField) => {
    const turn = sort.field === field && sort.direction === "asc";
    actions.setSort({ field, direction: turn ? "desc" : "asc" });
    close();
  };
  const arrow = sort.direction === "asc" ? " ↑" : " ↓";
  return <div role="menu" className={styles.menu} aria-label={t("projectFiles.filterLabel")} onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
    <span className={styles.menuHead}>{t("projectFiles.filterShow")}</span>
    {(["all", "linked"] as const).map(filterChoice)}
    <span className={styles.menuHead}>{t("projectFiles.filterType")}</span>
    {TYPES.map(filterChoice)}
    <span className={styles.menuHead}>{t("projectFiles.sortLabel")}</span>
    {(["name", "changed", "size"] as const).map((field) => <Choice key={field} on={sort.field === field} onChoose={() => sortBy(field)}>
      {t(SORT_LABEL[field])}{sort.field === field ? arrow : ""}
    </Choice>)}
  </div>;
}

/** The breadcrumb, 'Search in this folder', the 'All files ▾' menu (filter and sort) and the list / grid toggle (kept per browser). */
export function FileToolbar({ state, actions }: FilesPartProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const { setView } = actions;
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VIEW_KEY);
      if (saved === "list" || saved === "grid") setView(saved);
    } catch { /* storage off: the list */ }
  }, [setView]);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  const chooseView = (view: ViewMode) => {
    actions.setView(view);
    try { window.localStorage.setItem(VIEW_KEY, view); } catch { /* storage off */ }
  };
  const on = state.filter !== "all";

  return <div className={styles.toolbar} data-edge="">
    <BreadcrumbTrail state={state} actions={actions} />
    <label className={styles.search}>
      {SEARCH_ICON}
      <input type="search" aria-label={t("projectFiles.search")} placeholder={t("projectFiles.searchPlaceholder")} value={state.query}
        onChange={(e) => actions.setQuery(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); actions.setQuery(""); } }} />
    </label>
    <div className={styles.filterWrap} ref={wrap}>
      <button type="button" className={styles.control} data-on={on || undefined} aria-haspopup="menu" aria-expanded={open}
        aria-label={t("projectFiles.filterLabel")} onClick={() => setOpen(!open)}>
        {FILTER_ICON}
        {t(FILTER_LABEL[state.filter])}
        {CHEVRON}
      </button>
      {on && <button type="button" className={styles.clear} aria-label={t("projectFiles.clearFilter")} onClick={() => actions.setFilter("all")}>×</button>}
      {open && <FilterMenu state={state} actions={actions} close={() => setOpen(false)} />}
    </div>
    <div className={styles.toggle} role="group" aria-label={t("projectFiles.viewLabel")}>
      {(["list", "grid"] as const).map((view) => (
        <button key={view} type="button" aria-pressed={state.view === view} aria-label={t(VIEW_LABEL[view])} onClick={() => chooseView(view)}>
          {VIEW_ICON[view]}
        </button>
      ))}
    </div>
  </div>;
}
