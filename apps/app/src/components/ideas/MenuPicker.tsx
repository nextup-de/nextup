"use client";
// The actions menu's search and pick list for people and departments: who is affected, who sees it (RaiseMenu.tsx).
import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n";
import { Icon } from "./raiseIcons";
import type { MenuProps, MenuView } from "./RaiseMenu";
import s from "./Raise.module.css";
import { DeptChip, PersonFace } from "@/components/ui/elements";

type PickKey = "affected" | "visPick";
const PICKS: Record<PickKey, { depts: boolean; multi: boolean; ph: MessageKey }> = {
  affected: { depts: true, multi: true, ph: "ideas.menuSearchPeopleDepts" },
  visPick: { depts: true, multi: true, ph: "ideas.menuSearchPeopleDepts" },
};
const PAGE = 5;
export const isPick = (v: MenuView): v is PickKey => v in PICKS;

type Item = { id: string; label: string; meta: string; dept?: string };

export function MenuPicker(p: MenuProps & { view: PickKey; done: () => void }) {
  const t = useT();
  const cfg = PICKS[p.view];
  const ph = t(cfg.ph);
  const [q, setQ] = useState("");
  const [pages, setPages] = useState<Record<string, number>>({});
  const [openDept, setOpenDept] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => { input.current?.focus(); }, []);

  const sel = p.view === "affected" ? p.affected : p.extras.visTo;
  const set = (next: string[]) => {
    if (p.view === "affected") p.onAffected(next);
    else p.onExtras({ visTo: next });
  };
  const toggle = (id: string) => set(cfg.multi ? (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]) : (sel.includes(id) ? [] : [id]));
  const needle = q.trim().toLowerCase();
  const hit = (it: Item) => !needle || it.label.toLowerCase().includes(needle) || it.meta.toLowerCase().includes(needle);
  const deptName = (id: string) => p.depts.find((d) => d.id === id)?.name ?? id;
  const people: Item[] = p.people.filter((x) => x.name !== p.me).map((x) => ({ id: x.name, label: x.name, meta: x.role + " · " + deptName(x.dept) })).filter(hit);
  const depts: Item[] = cfg.depts ? p.depts.map((d) => ({ id: d.name, label: d.name, meta: t("ideas.menuPeople", { count: d.people }), dept: d.id })).filter(hit) : [];
  const page = (key: string, items: Item[]) => { const n = Math.max(1, Math.ceil(items.length / PAGE)), at = Math.min(pages[key] ?? 0, n - 1); return { at, n, rows: items.slice(at * PAGE, (at + 1) * PAGE) }; };
  const pager = (key: string, at: number, n: number) => n > 1 && (
    <div className={s.pager}>
      <button type="button" className={s.pageBtn} disabled={at === 0} onClick={() => setPages((x) => ({ ...x, [key]: at - 1 }))} aria-label={t("ideas.menuPrevPage")}>‹</button>
      <span className={s.pageText}>{at + 1} / {n}</span>
      <button type="button" className={s.pageBtn} disabled={at >= n - 1} onClick={() => setPages((x) => ({ ...x, [key]: at + 1 }))} aria-label={t("ideas.menuNextPage")}>›</button>
    </div>
  );
  const row = (it: Item, nested = false) => {
    const on = sel.includes(it.id);
    return (
      <button type="button" className={`${s.mRow} ${s.pickRow}`} onClick={() => toggle(it.id)} aria-pressed={on}>
        {!it.dept && <PersonFace name={it.label} />}
        <span className={s.pickText}><span className={s.pickName}>{it.dept ? <DeptChip name={it.label} /> : it.label}</span><span className={s.pickMeta}>{nested ? it.meta.split(" · ")[0] : it.meta}</span></span>
        <span className={s.checkBox} data-on={on}><Icon name="check" size={9} stroke="var(--nh-on-brand)" width={3.2} /></span>
      </button>
    );
  };
  const groups = [{ key: "people", label: t("ideas.menuPeopleHead"), items: people }, { key: "depts", label: t("ideas.menuDepartments"), items: depts }].filter((g) => g.items.length);

  return (
    <>
      <div className={s.pickSearch}><input ref={input} className={s.pickInput} value={q} onChange={(e) => { setQ(e.target.value); setPages({}); }} placeholder={ph} aria-label={ph} /></div>
      <div className={s.pickList}>
        {groups.map((g) => {
          const pg = page(g.key, g.items);
          return (
            <Fragment key={g.key}>
              <span className={s.pickHead}>{g.label}</span>
              {pg.rows.map((it) => {
                if (!it.dept) return <div key={it.id} className={s.pickLine}>{row(it)}</div>;
                const members: Item[] = p.people.filter((x) => x.dept === it.dept && x.name !== p.me).map((x) => ({ id: x.name, label: x.name, meta: x.role }));
                const open = openDept === it.dept, picked = members.filter((m) => sel.includes(m.id)).length, sp = page("dept:" + it.dept, members);
                return (
                  <Fragment key={it.id}>
                    <div className={s.pickLine}>
                      {row(it)}
                      {members.length > 0 && (
                        <button type="button" className={s.sub} aria-expanded={open} title={t("ideas.menuPickInDept")} onClick={() => setOpenDept(open ? null : it.dept ?? null)}>
                          <span>{(picked ? picked + "/" : "") + members.length}</span><Icon name="right" size={9} width={2.6} />
                        </button>
                      )}
                    </div>
                    {open && sp.rows.map((m) => <div key={m.id} className={s.pickLine} data-nested="true">{row(m, true)}</div>)}
                    {open && pager("dept:" + it.dept, sp.at, sp.n)}
                  </Fragment>
                );
              })}
              {pager(g.key, pg.at, pg.n)}
            </Fragment>
          );
        })}
        {!groups.length && <span className={s.noMatch}>{t("ideas.publishNoMatches")}</span>}
      </div>
      <div className={s.pickFoot}>
        <span className={s.pickCount}>{t("ideas.menuSelected", { count: sel.length })}</span>
        <button type="button" className={s.clear} onClick={() => set([])}>{t("ideas.menuClear")}</button>
        <button type="button" className={s.done} onClick={p.done}>{t("common.done")}</button>
      </div>
    </>
  );
}
