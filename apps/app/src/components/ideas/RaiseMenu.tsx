"use client";
// The actions menu behind the bolt button (and behind an item in the sidebar's lists): files, who is
// affected, who sees it (RAISE_ACTIONS). The receiver is chosen in the publish window. Opens upward when there is room.
// The start page shows the actions as a row of buttons in its composer instead (RaiseActions.tsx); each opens its own panel under it.
// The panels: MenuPicker (people and departments), MenuFilePanel, MenuVisPanel.
// Props in; the visibility choice waits in raisePreview.ts and goes with the case when it is raised.
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Dept, OrgPerson } from "@/features/company/types";
import { useLocale, useT } from "@/i18n/client";
import { DEFAULT_LOCALE, translate, type Locale, type MessageKey } from "@/i18n";
import { RAISE_ACTIONS } from "@/features/ideas/raise-actions";
import { Icon, type IconName } from "./raiseIcons";
import type { Extras, FileItem } from "./raisePreview";
import { isPick, MenuPicker } from "./MenuPicker";
import { MenuFilePanel } from "./MenuFilePanel";
import { MenuVisPanel } from "./MenuVisPanel";
import s from "./Raise.module.css";

export type MenuView = "main" | "file" | "affected" | "vis" | "visPick";
const TITLE: Record<Exclude<MenuView, "main">, MessageKey> = {
  file: "ideas.menuTitleFile",
  affected: "ideas.menuTitleAffected", vis: "ideas.menuTitleVis", visPick: "ideas.menuTitleVisPick",
};

// The actions, in the menu's order (RAISE_ACTIONS): the panel each opens, its icon, its name, whether it holds a
// choice, and what the composer's toolbar shows on it - the choice itself where there is one ("Affected · 2", "Private").
export type ActionRow = [Exclude<MenuView, "main" | "visPick">, IconName, string, boolean, string];
const ICON: Record<(typeof RAISE_ACTIONS)[number], IconName> = { file: "file", affected: "affected", vis: "vis" };
const VIS_ICON: Record<Extras["vis"], IconName> = { public: "vis", private: "lock", custom: "affected" };
export const actionsOf = (x: Extras, files: number, affected: number, locale: Locale = DEFAULT_LOCALE): ActionRow[] =>
  RAISE_ACTIONS.map((v) => {
    const tr = (k: MessageKey, vars?: Record<string, string | number>) => translate(locale, k, vars);
    const shown = v === "file" ? tr("ideas.actFile")
      : v === "affected" ? (affected ? tr("ideas.actAffectedN", { n: affected }) : tr("ideas.actAffected"))
      : x.vis === "private" ? tr("ideas.menuPrivate") : x.vis === "custom" ? (x.visTo.length ? tr("ideas.actVisPeople", { n: x.visTo.length }) : tr("ideas.cardCustom")) : tr("ideas.menuMyLeaders");
    return [v, v === "vis" ? VIS_ICON[x.vis] : ICON[v], tr(TITLE[v]), v === "file" ? files > 0 : v === "affected" ? affected > 0 : x.vis !== "public", shown];
  });

export type MenuProps = {
  at: "bar" | "card" | "under";
  view: MenuView;
  onView: (v: MenuView) => void;
  onClose: () => void;
  extras: Extras;
  onExtras: (next: Partial<Extras>) => void;
  affected: string[];
  onAffected: (next: string[]) => void;
  files: FileItem[];
  onAddFiles: (files: FileList | null) => void;
  onRemoveFile: (id: string) => void;
  people: readonly OrgPerson[];
  depts: readonly Dept[];
  me: string;
};

export function RaiseMenu(p: MenuProps) {
  const t = useT();
  const spot = useRef<HTMLSpanElement>(null); // where the menu belongs in the page
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ up: p.at === "bar", max: 400, x: 0, y: 0 });
  // Opened from the sidebar, the menu is drawn over the page (the sidebar clips what leaves it),
  // fixed beside the row it came from. Into the page root, so it keeps the page's sizes and fonts.
  const [host, setHost] = useState<HTMLElement | null>(null);

  // Open where there is room: upward when 195px fit above the button (or more than below), else down;
  // from the sidebar, to the right of the row and pulled back inside the screen; under a start-page
  // button, below it unless the space above is the bigger one, and never past the screen's edge.
  useLayoutEffect(() => {
    const anchor = spot.current?.parentElement;
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    if (p.at !== "bar") {
      const root = anchor.closest<HTMLElement>("[data-raise-root]");
      if (root !== host) { setHost(root); return; }
      const w = ref.current?.offsetWidth ?? 0, gap = 8;
      if (p.at === "under") {
        const below = window.innerHeight - r.bottom - 9 - gap, above = r.top - 9 - gap;
        const up = below < 260 && above > below;
        const x = Math.max(gap, Math.min(r.left, window.innerWidth - w - gap));
        setPlace({ up, max: Math.max(120, Math.floor(up ? above : below)), x, y: up ? window.innerHeight - r.top + 9 : r.bottom + 9 });
        return;
      }
      const x = Math.max(gap, Math.min(r.right + gap, window.innerWidth - w - gap));
      const y = Math.max(gap, Math.min(r.top, window.innerHeight - 240));
      setPlace({ up: false, max: Math.max(120, Math.floor(window.innerHeight - y - gap)), x, y });
      return;
    }
    const above = r.top - 17, below = window.innerHeight - r.bottom - 18;
    const up = above >= 195 || above >= below;
    setPlace({ up, max: Math.max(120, Math.floor(up ? above : below)), x: 0, y: 0 });
  }, [p.at, p.view, host]);

  const { onClose } = p;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const width = p.view === "main" ? undefined : isPick(p.view) ? "pick" : "panel";
  // Opened from its own button there is no list behind a panel: its arrow (and Done) close it.
  const closes = p.at === "under" && p.view !== "visPick";
  const back = () => (closes ? p.onClose() : p.onView(p.view === "visPick" ? "vis" : "main"));
  const vars = { "--menu-max": place.max + "px", "--list-max": Math.max(72, Math.min(225, place.max - 135)) + "px", "--menu-x": place.x + "px", "--menu-y": place.y + "px" } as React.CSSProperties;

  const menu = (
    <>
      <div className={s.backdrop} onClick={p.onClose} />
      <div ref={ref} className={s.menu} data-up={String(place.up)} data-at={p.at === "bar" ? undefined : p.at} data-w={width} style={vars} role="menu">
        {p.view === "main" && <MainRows {...p} />}
        {p.view !== "main" && (
          <div className={s.panel} data-pick={isPick(p.view) || undefined}>
            <button type="button" className={`${s.mRow} ${s.back}`} onClick={back} title={closes ? t("common.close") : t("common.back")}>
              <Icon name={closes ? "x" : "left"} size={10.5} stroke="var(--nh-mute)" width={2.6} />
              <span className={s.backLabel}>{t(TITLE[p.view])}</span>
            </button>
            {isPick(p.view) && <MenuPicker key={p.view} {...p} view={p.view} done={back} />}
            {p.view === "file" && <MenuFilePanel {...p} />}
            {p.view === "vis" && <MenuVisPanel {...p} />}
          </div>
        )}
      </div>
    </>
  );
  if (p.at === "bar") return <><span ref={spot} hidden />{menu}</>;
  return <><span ref={spot} hidden />{host && createPortal(menu, host)}</>;
}

function MainRows(p: MenuProps) {
  const locale = useLocale();
  return actionsOf(p.extras, p.files.length, p.affected.length, locale).map(([v, icon, label, set]) => (
    <Fragment key={v}>
      <button type="button" role="menuitem" className={s.mRow} onClick={() => p.onView(v)}>
        <Icon name={icon} size={12.75} stroke="var(--nh-ink)" />
        <span className={s.mLabel}>{label}</span>
        <span className={s.mSet} data-on={set} />
        <Icon name="right" size={9.75} stroke="var(--nh-mute-2)" width={2.6} />
      </button>
    </Fragment>
  ));
}
