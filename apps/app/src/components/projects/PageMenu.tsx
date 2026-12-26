"use client";
// The ⋯ menu of a page someone added in the page layer: rename, pick an icon, delete.
import { PAGE_ICONS, type PageIcon } from "@/features/projects/sidebar";
import { useT } from "@/i18n/client";
import { PageGlyph, Svg } from "@/components/team-pages/PageGlyph";
import s from "./ProjectsSidebar.module.css";

export function PageMenu({ m, onRename, onIcons, onIcon, onDelete }: {
  m: { icons: boolean; sure: boolean }; onRename: () => void; onIcons: () => void; onIcon: (i: PageIcon) => void; onDelete: () => void;
}) {
  const t = useT();
  return (
    <>
      <button type="button" role="menuitem" className={s.item} onClick={onRename}>
        <span className={s.slot}><Svg size={16}><path d="M3 13L3.6 10.4L10.6 3.4C11.2 2.8 12.2 2.8 12.6 3.4C13.2 3.8 13.2 4.8 12.6 5.4L5.6 12.4Z" /></Svg></span>{t("projects.sbRename")}
      </button>
      <button type="button" role="menuitem" className={s.item} aria-expanded={m.icons} onClick={onIcons}>
        <span className={s.slot}><Svg size={16}><circle cx="8" cy="8" r="5.6" /><path d="M5.8 9.6C6.8 10.8 9.2 10.8 10.2 9.6" /></Svg></span>{t("projects.sbIcon")}
      </button>
      {m.icons && (
        <div className={s.icons}>
          {PAGE_ICONS.map((i) => <button key={i} type="button" className={s.iconPick} aria-label={i} onClick={() => onIcon(i)}><PageGlyph icon={i} /></button>)}
        </div>
      )}
      <span className={s.sep} />
      <button type="button" role="menuitem" className={s.item} data-danger onClick={onDelete}>
        <span className={s.slot}><Svg size={16}><path d="M3 4.6H13M6.4 4.6V3.2H9.6V4.6M4.4 4.6L5 13H11L11.6 4.6" /></Svg></span>
        {m.sure ? t("projects.sbDeleteYes") : t("projects.sbDelete")}
      </button>
    </>
  );
}
