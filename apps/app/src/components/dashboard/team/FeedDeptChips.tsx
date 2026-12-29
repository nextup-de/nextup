"use client";
// The Feed's department chips (FeedView): All and at most three units, the rest in a menu.
import { useT } from "@/i18n/client";
import { deptTone } from "@/lib/dept-tone";
import s from "./Feed.module.css";
import { quietCount } from "./feedMarks";
import type { Feed } from "./useFeed";

export function FeedDeptChips({ f }: { f: Feed }) {
  const t = useT();
  const { chips, dept, setDept, bySite, deptCount, moreDepts, menu, setMenu } = f;
  return (
    <div className={s.chips}>
      {chips.map((d) => (
        <button key={d} type="button" className={s.chip} data-dept-tone={d === "All" ? undefined : deptTone(d)} data-on={dept === d ? "true" : undefined} aria-pressed={dept === d} onClick={() => setDept(d)}>
          {d === "All" ? t("team.feedAll") : d}{quietCount(d === "All" ? bySite.length : deptCount(d), s.chipCount)}
        </button>
      ))}
      {moreDepts.length > 0 && (
        <div className={s.menuAnchor}>
          <button type="button" className={s.more} aria-expanded={menu === "dept"} aria-haspopup="menu" onClick={() => setMenu(menu === "dept" ? null : "dept")}>
            {t("feed.moreDepts")}
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
          </button>
          {menu === "dept" && (
            <div className={s.menu} data-first="true" role="menu">
              {moreDepts.map((d) => (
                <button key={d} type="button" role="menuitemradio" aria-checked={dept === d} className={s.pick} data-empty={deptCount(d) === 0 ? "true" : undefined} onClick={() => { setDept(d); setMenu(null); }}>
                  <span className={s.label}>{d}</span>
                  <span className={s.count}>{deptCount(d)}</span>
                  <span className={s.check} />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
