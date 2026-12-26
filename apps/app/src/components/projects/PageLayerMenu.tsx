"use client";
// The page layer's open menu: add a page of a kind, or rename, re-icon and delete an added one. Deleting asks once
// more first.
import { PAGE_KINDS } from "@/features/projects/sidebar";
import { useT } from "@/i18n/client";
import { PageMenu } from "./PageMenu";
import { PageGlyph } from "@/components/team-pages/PageGlyph";
import type { Menu, usePageLayer } from "./usePageLayer";
import s from "./ProjectsSidebar.module.css";

export function PageLayerMenu({ menu, layer }: { menu: Menu & { x: number; y: number }; layer: ReturnType<typeof usePageLayer> }) {
  const t = useT();
  const { setMenu, add } = layer;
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
          </>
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
