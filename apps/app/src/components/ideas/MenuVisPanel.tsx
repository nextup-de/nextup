"use client";
// The actions menu's panel for who sees it: private, my leaders, or picked people (RaiseMenu.tsx).
import { useT } from "@/i18n/client";
import { Icon, PATH, type IconName } from "./raiseIcons";
import type { Extras } from "./raisePreview";
import type { MenuProps } from "./RaiseMenu";
import s from "./Raise.module.css";

export function MenuVisPanel(p: MenuProps) {
  const t = useT();
  const opts: [Extras["vis"], string, IconName][] = [["private", t("ideas.menuPrivate"), "lock"], ["public", t("ideas.menuMyLeaders"), "vis"], ["custom", t("ideas.cardCustom"), "affected"]];
  return opts.map(([k, label, icon]) => (
    <button key={k} type="button" className={s.mRow} data-tall="true" onClick={() => { p.onExtras({ vis: k }); if (k === "custom") p.onView("visPick"); }}>
      <Icon name={icon} size={12.75} stroke="var(--nh-ink)" />
      <span className={s.mLabel}>{label}</span>
      <svg className={s.mCheck} data-on={p.extras.vis === k} width="10.5" height="10.5" viewBox="0 0 24 24" fill="none" stroke="var(--nh-ink)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATH.check} /></svg>
    </button>
  ));
}
