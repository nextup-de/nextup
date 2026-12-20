"use client";
// The org editor's left side: the unit tree with a search, people per unit and a dot for a vacant seat.
import type { Knowledge } from "@/features/knowledge";
import { visibleRows } from "@/features/settings/org-view";
import { useFormat, useT } from "@/i18n/client";
import { DeptChip } from "@/components/ui/elements";
import type { OrgEditorState } from "./useOrgEditor";
import s from "./settings.module.css";
import o from "./OrgEditor.module.css";

export function OrgUnitTree({ v, knowledge: k }: { v: OrgEditorState; knowledge: Knowledge }) {
  const t = useT();
  const fmt = useFormat();
  const { rows, open, query, setQuery, picked, setPicked, toggle, peopleOf, vacancy } = v;
  return (
    <section className={`${s.card} ${o.tree}`}>
      <h2 className={s.cardTitle}>{t("settingsOrg.unitsTitle")}</h2>
      <input className={s.input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("settingsOrg.searchUnits")} aria-label={t("settingsOrg.searchUnits")} />
      <ul className={o.treeList}>
        {visibleRows(rows, k.units, open, query).map(({ unit: u, depth, hasChildren }) => (
          <li key={u.id} className={o.treeRow} style={{ ["--depth" as string]: depth }} aria-current={u.key === picked ? "true" : undefined}>
            {hasChildren ? (
              <button type="button" className={o.twisty} data-open={open.has(u.id) || query ? "" : undefined} aria-label={t("settingsOrg.toggleUnit", { name: u.name })} aria-expanded={open.has(u.id)} onClick={() => toggle(u.id)}>▸</button>
            ) : <span className={o.twisty} />}
            <button type="button" className={o.treeName} data-top={depth === 0 ? "" : undefined} onClick={() => setPicked(u.key)} data-testid={`settings-org-unit-${u.key}`}><DeptChip name={u.name} /></button>
            <span className={o.people} title={t("settingsOrg.unitPeople", { n: fmt.number(peopleOf(u)) })} data-testid={`settings-org-people-${u.key}`}>{peopleOf(u) > 0 ? fmt.number(peopleOf(u)) : ""}</span>
            {vacancy.has(u.id) ? <span className={o.dot} title={t("settingsOrg.vacantSeats")} aria-label={t("settingsOrg.vacantSeats")} /> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
