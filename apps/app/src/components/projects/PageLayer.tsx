"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import type { CustomPage } from "@/features/projects/sidebar";
import { useT } from "@/i18n/client";
import { Glide } from "./Glide";
import { PageLayerMenu } from "./PageLayerMenu";
import { PageGlyph, Svg } from "./sidebarIcons";
import { usePageLayer, type TabInfo } from "./usePageLayer";
import s from "./ProjectsSidebar.module.css";

/** Layer 2's list of pages, for a project or an idea: the standard ones and the added ones, in the dragged order. */
export function PageLayer({ storeId, from, tabs: baseTabs, extraTabs = [], base, pageUrl, current, tabUrl, tabInfo, editor, head, back, onBack }: {
  /** `tabs`: the standard pages it always has; `extraTabs`: standard pages its people may add and take away again. */
  storeId: string; from: string | null; tabs: readonly string[]; extraTabs?: readonly string[]; base: string; pageUrl: (id: string) => string; current: string;
  tabUrl: (key: string) => string; tabInfo: (key: string) => TabInfo; editor: boolean;
  head: React.ReactNode; back: string; onBack: () => void;
}) {
  const t = useT();
  const layer = usePageLayer({ storeId, from, baseTabs, extraTabs, base, pageUrl, current, tabUrl });
  const { entries, currentKey, menu, renaming, drag, setDrag, urlOf, keyOf, openMenu, drop } = layer;

  return (
    <div className={s.layer}>
      <button type="button" className={s.back} onClick={onBack}>
        <span className={s.slot}><Svg size={14}><path d="M8.6 3.2L4.8 7L8.6 10.8" /></Svg></span>
        <span className={s.label}>{back}</span>
      </button>
      {head}

      <span className={s.group}>{t("projects.sbPages")}</span>
      <nav className={s.pages} aria-label={t("projects.sbPages")} onDragEnd={() => setDrag(null)}>
        {entries.map((e) => {
          const k = keyOf(e);
          const custom = e.kind === "custom" ? e.page : null;
          const info = e.kind === "tab" ? tabInfo(e.key) : null;
          const label = e.kind === "custom" ? e.page.title : info?.label ?? k;
          const dropAt = drag && drag.over === k && drag.id !== k ? (drag.before ? "before" : "after") : undefined;
          if (renaming === k && custom) {
            return <RenameRow key={k} page={custom} onDone={(title) => layer.rename(k, title)} />;
          }
          return (
            <div key={k} className={s.pageRow} data-drop={dropAt} data-dragging={drag?.id === k || undefined}
              draggable={editor} onDragStart={(ev) => { ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", k); setDrag({ id: k, over: null, before: true }); }}
              onDragOver={(ev) => {
                if (!drag) return;
                ev.preventDefault();
                const r = ev.currentTarget.getBoundingClientRect();
                const before = ev.clientY < r.top + r.height / 2;
                if (drag.over !== k || drag.before !== before) setDrag({ ...drag, over: k, before });
              }}
              onDrop={(ev) => { ev.preventDefault(); drop(); }}>
              <Link href={urlOf(e)} className={s.row} aria-current={currentKey === k ? "page" : undefined} draggable={false}>
                <span className={s.slot}>
                  <span className={s.icon}>{custom ? <PageGlyph icon={custom.icon} /> : info?.icon}</span>
                  {editor && <span className={s.grip} title={t("projects.sbDrag")}><Svg size={16} fill><circle cx="6" cy="4" r="1.1" /><circle cx="10" cy="4" r="1.1" /><circle cx="6" cy="8" r="1.1" /><circle cx="10" cy="8" r="1.1" /><circle cx="6" cy="12" r="1.1" /><circle cx="10" cy="12" r="1.1" /></Svg></span>}
                </span>
                <Glide text={label} />
                {info?.count !== undefined && <span className={s.count}>{info.count}</span>}
              </Link>
              {editor && (custom || extraTabs.includes(k)) && (
                <button type="button" className={s.more} data-open={menu?.kind !== "add" && menu?.id === k || undefined} aria-label={t("projects.sbMore", { page: label })}
                  onClick={(ev) => openMenu(custom ? { kind: "page", id: k, icons: false, sure: false } : { kind: "tab", id: k, sure: false }, ev.currentTarget)}>
                  <Svg size={14} fill><circle cx="3" cy="7" r="1.1" /><circle cx="7" cy="7" r="1.1" /><circle cx="11" cy="7" r="1.1" /></Svg>
                </button>
              )}
            </div>
          );
        })}
        {editor && (
          <button type="button" className={s.row} data-quiet onClick={(ev) => openMenu({ kind: "add" }, ev.currentTarget)}>
            <span className={s.slot}><Svg size={14}><path d="M7 3V11M3 7H11" /></Svg></span>
            <span className={s.label}>{t("projects.sbAddPage")}</span>
          </button>
        )}
      </nav>

      {menu && <PageLayerMenu menu={menu} layer={layer} tabInfo={tabInfo} />}
    </div>
  );
}

function RenameRow({ page, onDone }: { page: CustomPage; onDone: (title: string | null) => void }) {
  const [v, setV] = useState(page.title);
  const done = useRef(false);
  const finish = (title: string | null) => { if (done.current) return; done.current = true; onDone(title); };
  return (
    <div className={s.row} data-editing>
      <span className={s.slot}><PageGlyph icon={page.icon} /></span>
      <input className={s.rename} value={v} autoFocus onFocus={(e) => e.currentTarget.select()} onChange={(e) => setV(e.target.value)}
        aria-label={page.title} onBlur={() => finish(v)}
        onKeyDown={(e) => { if (e.key === "Enter") finish(v); if (e.key === "Escape") finish(null); }} />
    </div>
  );
}
