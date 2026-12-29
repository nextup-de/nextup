"use client";
// The Feed's quiet controls on the right (FeedView): one Filter menu with site, unit and sort, and the archive.
import { useT } from "@/i18n/client";
import { archiveOf, inView } from "@/features/cases/discussion";
import { FEED_SORT_KEY, FEED_SORTS, inUnit } from "@/features/cases/feed";
import s from "./Feed.module.css";
import { quietCount } from "./feedMarks";
import { ALL_SITES, ALL_UNITS } from "./feedItems";
import type { Feed } from "./useFeed";

export function FeedFilterMenu({ f }: { f: Feed }) {
  const t = useT();
  const { menu, setMenu, filtered, sites, site, setSite, units, unit, setUnit, visible, inSites, unitIdOf, sort, setSort, split, view, setView, otherView, everything } = f;
  return (
    <div className={s.barMenus}>
      {menu && <div className={s.closeMenu} onClick={() => setMenu(null)} aria-hidden="true" />}
      <div className={s.menuAnchor}>
        <button type="button" className={s.toggleSort} onClick={() => setMenu(menu === "filter" ? null : "filter")} aria-expanded={menu === "filter"} aria-haspopup="menu" data-testid="feed-filter">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
          {t("feed.filter")}{quietCount(filtered, s.count)}
        </button>
        {/* Site, unit and sort in one menu; it stays open while the reader picks, Escape or a click outside closes it. */}
        {menu === "filter" && (
          <div className={s.menu} data-first="true" role="menu" aria-label={t("feed.filter")}>
            <div className={s.group} role="group" aria-label={t("feed.filterSite")}>
              <span className={s.groupHead} aria-hidden="true">{t("feed.filterSite")}</span>
              {[{ id: ALL_SITES, name: t("team.feedAllSites") }, ...sites].map((x) => (
                <button key={x.id} type="button" role="menuitemradio" aria-checked={site === x.id} className={s.pick} data-on={site === x.id ? "true" : undefined} onClick={() => { setSite(x.id); setUnit(ALL_UNITS); }}>
                  <span className={s.label}>{x.name}</span>
                  {quietCount(visible.filter((v) => inSites(v, x.id)).length, s.count)}
                  <span className={s.check}>{site === x.id ? "✓" : ""}</span>
                </button>
              ))}
            </div>
            {units.length > 0 && (
              <div className={s.group} role="group" aria-label={t("feed.filterUnit")}>
                <span className={s.groupHead} aria-hidden="true">{t("feed.filterUnit")}</span>
                {[{ id: ALL_UNITS, name: t("feed.allUnits") }, ...units].map((x) => (
                  <button key={x.id} type="button" role="menuitemradio" aria-checked={unit === x.id} className={s.pick} data-on={unit === x.id ? "true" : undefined} onClick={() => setUnit(x.id)}>
                    <span className={s.label}>{x.name}</span>
                    {quietCount(visible.filter((v) => inSites(v, site) && (x.id === ALL_UNITS || inUnit(unitIdOf(v.c), x.id))).length, s.count)}
                    <span className={s.check}>{unit === x.id ? "✓" : ""}</span>
                  </button>
                ))}
              </div>
            )}
            <div className={s.group} role="group" aria-label={t("feed.filterSort")}>
              <span className={s.groupHead} aria-hidden="true">{t("feed.filterSort")}</span>
              {FEED_SORTS.map((k) => (
                <button key={k} type="button" role="menuitemradio" aria-checked={sort === k} className={s.pick} data-on={sort === k ? "true" : undefined} onClick={() => setSort(k)}>
                  <span className={s.label}>{t(FEED_SORT_KEY[k])}</span>
                  <span className={s.check}>{sort === k ? "✓" : ""}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      {split && (
        <button type="button" className={s.toggleArchive} onClick={() => { setView(otherView); setMenu(null); }}>
          {view === "open" ? t("dashboard.archiveArchive") : t("feed.backToOpen")}
          {quietCount(everything.filter((x) => inView(archiveOf(x.c), otherView)).length, s.count)}
        </button>
      )}
    </div>
  );
}
