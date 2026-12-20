"use client";
// The page layer's open menu: add a page (a kind or a standard page taken away before), hide a standard page, or
// rename, re-icon and delete an added one. Hiding and deleting ask once more first.
import { PAGE_KINDS } from "@/features/projects/sidebar";
import { useT } from "@/i18n/client";
import { PageMenu } from "./PageMenu";
import { PageGlyph, Svg } from "./sidebarIcons";
import type { Menu, TabInfo, usePageLayer } from "./usePageLayer";
import s from "./ProjectsSidebar.module.css";

export function PageLayerMenu({ menu, layer, tabInfo }: { menu: Menu & { x: number; y: number }; layer: ReturnType<typeof usePageLayer>; tabInfo: (key: string) => TabInfo }) {
  const t = useT();
  const { setMenu, addable, add, addStandard } = layer;
  return (
    <>
      <button type="button" className={s.scrim} aria-label={t("common.cancel")} onClick={() => setMenu(null)} />
      <div className={s.menu} data-kind={menu.kind} role="menu" style={{ "--mx": menu.x + "px", "--my": menu.y + "px" } as React.CSSProperties}>
        {menu.kind === "add" ? (
          <>
            <span className={s.menuHead}>{t("projects.sbAddTitle")}</span>
            {PAGE_KINDS.map((k) => (
              <button key={k} type="button" role="menuitem" className={s.kind} onClick={() => add(k)}>
                <span className={s.slot}><PageGlyph icon={k === "page" ? "doc" : k} /></span>
                <span className={s.kindText}>
                  <span className={s.kindName}>{t(("projects.kind_" + k) as "projects.kind_page")}</span>
                  <span className={s.kindSub}>{t(("projects.kind_" + k + "Sub") as "projects.kind_pageSub")}</span>
                </span>
              </button>
            ))}
            {addable.map((k) => {
              const info = tabInfo(k);
              return (
                <button key={k} type="button" role="menuitem" className={s.kind} onClick={() => addStandard(k)}>
                  <span className={s.slot}>{info.icon}</span>
                  <span className={s.kindText}>
                    <span className={s.kindName}>{info.label}</span>
                    <span className={s.kindSub}>{t(("projects.kind_" + k + "Sub") as "projects.kind_chatsSub")}</span>
                  </span>
                </button>
              );
            })}
          </>
        ) : menu.kind === "tab" ? (
          <button type="button" role="menuitem" className={s.item} data-danger onClick={() => {
            if (!menu.sure) return setMenu({ ...menu, sure: true });
            layer.hideTab(menu.id);
          }}>
            <span className={s.slot}><Svg size={16}><path d="M3 4.6H13M6.4 4.6V3.2H9.6V4.6M4.4 4.6L5 13H11L11.6 4.6" /></Svg></span>
            {menu.sure ? t("projects.sbHideYes") : t("projects.sbHidePage")}
          </button>
        ) : (
          <PageMenu m={menu}
            onRename={() => { layer.setRenaming(menu.id); setMenu(null); }}
            onIcons={() => setMenu({ ...menu, icons: !menu.icons })}
            onIcon={(icon) => layer.setIcon(menu.id, icon)}
            onDelete={() => {
              if (!menu.sure) return setMenu({ ...menu, sure: true });
              layer.deletePage(menu.id);
            }} />
        )}
      </div>
    </>
  );
}
