"use client";
// A sortable column header: pressed, it sorts by its column and opens the menu of sorts and directions.
import { SORT_KEYS, type SortDir, type SortKey } from "@/features/overview/items";
import type { RowCtx } from "./rowCtx";
import s from "./OverviewList.module.css";

export function SortHead({ ctx, k, label, className }: { ctx: RowCtx; k: SortKey; label: string; className: string }) {
  const { t } = ctx;
  const opened = ctx.pop?.kind === "sort" && ctx.prefs.sort === k;
  const active = ctx.prefs.sort === k && k !== "needs";
  return (
    <span role="columnheader" className={className + " " + s.anchor} data-pop={opened ? "true" : undefined} aria-sort={active ? (ctx.prefs.dir === "newest" ? "descending" : "ascending") : undefined}>
      <button type="button" className={s.sortBtn} data-active={active || opened ? "true" : undefined} onClick={() => { if (!opened) ctx.setPrefs({ sort: k }); ctx.toggle({ id: "sort", kind: "sort" }); }}>
        {label}{(active || opened) && <span aria-hidden="true"> ▾</span>}
      </button>
      {opened && (
        <div className={s.menu} data-side="left" role="menu">
          <span className={s.menuLabel}>{t("projects.ovSortBy")}</span>
          {SORT_KEYS.map((key) => (
            <button key={key} type="button" role="menuitemradio" aria-checked={ctx.prefs.sort === key} className={s.item} onClick={() => ctx.setPrefs({ sort: key })}>
              <span>{t(("projects.ovSort_" + key) as "projects.ovSort_needs")}</span>
              {ctx.prefs.sort === key ? <span className={s.on}>✓</span> : key === "needs" ? <kbd>{t("projects.ovSortDefault")}</kbd> : null}
            </button>
          ))}
          <hr />
          {(["newest", "oldest"] as SortDir[]).map((d) => (
            <button key={d} type="button" role="menuitemradio" aria-checked={ctx.prefs.dir === d} className={s.item} onClick={() => ctx.setPrefs({ dir: d })}>
              <span>{d === "newest" ? t("projects.ovNewest") : t("projects.ovOldest")}</span>{ctx.prefs.dir === d && <span className={s.on}>✓</span>}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}
