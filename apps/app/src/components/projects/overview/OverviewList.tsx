"use client";
// The Projects Overview (Paper "Overview · final + interactions", A list and B grid): every idea still moving and every
// project this person may see, in one list. Pills (All, Ideas, Projects, Your move - kept in the address as ?show=),
// search, a sort from the column headers, list or grid (remembered per browser), and per item a ⋯ menu, a status chip
// that explains itself and the person on the desk. The items are facts from features/overview/items; this draws them.
// Remind and Follow are stand-ins: they are only noted in this browser and nobody is told (overviewListPrefs.ts says what is missing).
import { SHOWS, type OverviewItem } from "@/features/overview/items";
import { useT } from "@/i18n/client";
import { NoMatch } from "./NoMatch";
import { OverviewCard } from "./OverviewCard";
import { OverviewRow } from "./OverviewRow";
import { GridIcon, ListIcon, SearchIcon } from "./overviewIcons";
import { SortHead } from "./SortHead";
import { useOverviewList } from "./useOverviewList";
import s from "./OverviewList.module.css";

export function OverviewList({ items }: { items: OverviewItem[] }) {
  const t = useT();
  const { show, setShow, q, setQ, person, setPerson, setPrefs, searchRef, view, counts, shown, ctx } = useOverviewList(items);

  if (items.length === 0) return <Empty />;

  const footer = q ? t("projects.ovFooterSearch", { count: shown.length, q })
    : person ? t("projects.ovFooterPerson", { shown: shown.length, total: items.length, name: person })
    : show === "move" ? t("projects.ovFooterMove", { shown: shown.length, total: items.length })
    : show !== "all" ? t("projects.ovFooterShown", { shown: shown.length, total: items.length }) : null;
  const reset = q ? { label: t("projects.ovClearSearch"), go: () => setQ("") } : { label: t("projects.ovShowAll"), go: () => { setPerson(null); setShow("all"); } };

  return (
    <div className={s.root}>
      {/* One row of controls (DESIGN_RULES §1, §9): no heading that repeats the area, and no "New idea" under Projects (§8). */}
      <div className={s.filters}>
        <div className={s.pills} role="tablist" aria-label={t("projects.ovTitle")}>
          {SHOWS.filter((k) => k !== "ideas" && k !== "projects").map((k) => ( // projects only: All and Your move
            <button key={k} type="button" role="tab" aria-selected={show === k} className={s.pill} onClick={() => setShow(k)}>
              {t(("projects.ovShow_" + k) as "projects.ovShow_all")} <span className={s.pillCount} data-move={k === "move" && counts.move > 0 ? "true" : undefined}>{counts[k]}</span>
            </button>
          ))}
          {person && <button type="button" className={s.personChip} onClick={() => setPerson(null)}>{t("projects.ovOnlyName", { name: person })} <span aria-hidden="true">×</span></button>}
        </div>
        <label className={s.search} data-active={q ? "true" : undefined}>
          <SearchIcon />
          <input ref={searchRef} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("projects.ovSearch")} aria-label={t("projects.ovSearch")} />
          {q && <button type="button" className={s.clear} onClick={() => setQ("")} aria-label={t("projects.ovClear")}>×</button>}
        </label>
        <div className={s.views} role="group" aria-label={t("projects.ovViewList") + " / " + t("projects.ovViewGrid")}>
          <button type="button" className={s.viewBtn} aria-pressed={view === "grid"} aria-label={t("projects.ovViewGrid")} onClick={() => setPrefs({ view: "grid" })}><GridIcon /></button>
          <button type="button" className={s.viewBtn} aria-pressed={view === "list"} aria-label={t("projects.ovViewList")} onClick={() => setPrefs({ view: "list" })}><ListIcon /></button>
        </div>
      </div>

      {shown.length === 0 && q ? (
        <NoMatch q={q} onClear={() => setQ("")} />
      ) : view === "list" ? (
        <div className={s.table} role="table" aria-label={t("projects.ovTitle")}>
          <div className={s.headRow} role="row">
            <SortHead ctx={ctx} k="name" label={t("projects.ovColName")} className={s.cName} />
            <SortHead ctx={ctx} k="stage" label={t("projects.ovColStage")} className={s.cStage} />
            <SortHead ctx={ctx} k="updated" label={t("projects.ovColUpdated")} className={s.cUpdated} />
            <span role="columnheader" className={s.cDesk}>{t("projects.ovColDesk")}</span>
            <SortHead ctx={ctx} k="needs" label={t("projects.ovColStatus")} className={s.cStatus} />
          </div>
          {shown.map((i) => <OverviewRow key={i.id} i={i} ctx={ctx} />)}
        </div>
      ) : (
        <div className={s.grid}>
          {shown.map((i) => <OverviewCard key={i.id} i={i} ctx={ctx} />)}
        </div>
      )}

      {footer && shown.length > 0 && (
        <div className={s.footer}><span>{footer}</span><button type="button" className={s.link} onClick={reset.go}>{reset.label}</button></div>
      )}
    </div>
  );
}

function Empty() {
  const t = useT();
  return <div className={s.root}><p className={s.emptyLine}>{t("projects.ovEmptyTitle")}</p></div>;
}
