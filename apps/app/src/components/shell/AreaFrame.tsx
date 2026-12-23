"use client";
// One side view per area (DESIGN_RULES §4): the area's pages on the left, edge to edge under the bar, as the Projects
// area has them (components/projects/ProjectsFrame.tsx). It starts hidden, the calm start, save in the areas of
// OPEN_AT_START; one button at the top left brings it back. The choice is remembered in this browser under the key
// Projects already keeps, so once made the side view is open or hidden in every area alike. On a laptop or monitor it is the area's only navigation: the strip of tabs under
// the bar is not drawn (SectionTabs, `side`). A phone has no side view and keeps the strip.
// A page puts its own list under the pages with <AreaSideSlot>: the inbox's open items, the raiser's ideas.
import Link from "next/link";
import { createContext, useContext, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { sectionTabsFor, type SectionKey } from "@/config/nav";
import { useT } from "@/i18n/client";
import { PageIcon, PanelIcon } from "./AreaIcons";
import s from "./AreaFrame.module.css";

/** The raise page's own side view draws the same marks (components/ideas/RaiseSidebar.tsx). */
export { PageIcon };

const KEY = "nh.projectsSidebar"; // one choice for every area
const listeners = new Set<() => void>();
// Where the side view starts open until the viewer chooses: the Inbox, so the walk through it is in view beside an open
// idea (Kevin, 17 Nov 2026; he is asked whether it stays). Every other area starts hidden.
const OPEN_AT_START: readonly SectionKey[] = ["inbox"];
type Sb = "open" | "hidden";
const startOf = (section: SectionKey): Sb => (OPEN_AT_START.includes(section) ? "open" : "hidden");
const readSb = (section: SectionKey): Sb => {
  try { const v = window.localStorage.getItem(KEY); return v === "open" || v === "hidden" ? v : startOf(section); } catch { return startOf(section); }
};
const subscribeSb = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/** Where a page's own list goes: the box under the pages. Null while the side view is hidden. */
const SlotContext = createContext<HTMLElement | null>(null);
/** Where a page's own column on the right goes (the idea page's NextUp AI chat): after the page, so the page makes room. */
const EndContext = createContext<HTMLElement | null>(null);

export function AreaFrame({ section, active, children }: { section: SectionKey; active: string; children: React.ReactNode }) {
  const { href, serverMode } = useWorkspace();
  const { role } = useViewer();
  const t = useT();
  const sb = useSyncExternalStore(subscribeSb, () => readSb(section), () => startOf(section));
  // The side view slides only when its button is pressed: a page load draws it where the viewer left it, without motion.
  const [moved, setMoved] = useState(false);
  const set = (v: Sb) => { setMoved(true); try { window.localStorage.setItem(KEY, v); } catch { /* storage off */ } listeners.forEach((fn) => fn()); };
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [end, setEnd] = useState<HTMLElement | null>(null);
  const pages = sectionTabsFor(section, { role, serverMode });
  const name = pages[0] ? t(pages[0].labelKey) : section; // the area's name; "Main" is the bar's nav alone

  return (
    <div className={s.root} data-sb={sb} data-section={section} data-moved={moved ? "true" : undefined} data-testid="area-frame">
      <aside className={s.side} aria-label={name} inert={sb === "hidden"}>
        {/* Hidden, it draws nothing: no list or links left in the page for a reader or a test. */}
        {sb === "open" && (
          <div className={s.sb}>
            <div className={s.top}>
              <button type="button" className={s.iconBtn} onClick={() => set("hidden")} title={t("projects.sbHide")} aria-label={t("projects.sbHide")}>
                <PanelIcon />
              </button>
            </div>
            <nav className={s.pages} aria-label={name} data-testid={`${section}-pages`}>
              {pages.map((page) => (
                <Link key={page.key} href={href(page.href)} className={s.row} aria-current={page.key === active ? "page" : undefined}>
                  <span className={s.slot}><PageIcon k={page.key} /></span>
                  <span className={s.label}>{t(page.labelKey)}</span>
                </Link>
              ))}
            </nav>
            <div className={s.lower} ref={setSlot} />
          </div>
        )}
      </aside>
      <div className={s.main}>
        {sb === "hidden" && (
          <button type="button" className={s.show} onClick={() => set("open")} title={t("projects.sbShow")} aria-label={t("projects.sbShow")}>
            <PanelIcon />
          </button>
        )}
        <div className={s.inner}>
          <SlotContext.Provider value={sb === "open" ? slot : null}><EndContext.Provider value={end}>{children}</EndContext.Provider></SlotContext.Provider>
        </div>
      </div>
      <div className={s.end} ref={setEnd} />
    </div>
  );
}

/** A page's own list in its area's side view, under the pages. Draws nothing while the side view is hidden or on a phone. */
export function AreaSideSlot({ children }: { children: React.ReactNode }) {
  const slot = useContext(SlotContext);
  return slot ? createPortal(children, slot) : null;
}

/** A page's own column on the right of its area, after the page (the idea page's NextUp AI chat). */
export function AreaEndSlot({ children }: { children: React.ReactNode }) {
  const end = useContext(EndContext);
  return end ? createPortal(children, end) : null;
}
