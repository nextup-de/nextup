"use client";
// The ⋯ menu of one event-backed project page: its actions, or one section of it (the new name, the icons, the page to merge into, the
// pages removed lately). Opened and closed by usePageMenu; what the actions do comes from the list (LoggedProjectPages).
import type { RefObject } from "react";
import { pageRowMenu } from "@/features/projects/page-drag";
import { LIMITS, PAGE_ICON_KEYS } from "@/features/projects/pages";
import type { ProjectPage, RemovedItem } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { PageGlyph } from "@/components/team-pages/PageGlyph";
import type { usePageActs } from "./page/usePageActs";
import type { usePageMenu } from "./usePageMenu";
import s from "./ProjectsSidebar.module.css";

type Menu = ReturnType<typeof usePageMenu>;
type MenuProps = {
  state: Omit<Menu, "menuPanel" | "menu"> & { menu: NonNullable<Menu["menu"]> };
  acts: ReturnType<typeof usePageActs>;
  pages: ProjectPage[]; selected: ProjectPage; removed: RemovedItem[];
  title: (page: ProjectPage) => string;
  editor: boolean;
  onMerge: (into: string) => void; onRemoved: () => void;
};

function RenameForm({ state: { draft, setDraft, busy, send }, acts, selected }: MenuProps) {
  const t = useT();
  const name = draft.trim();
  return <form onSubmit={(event) => { event.preventDefault(); if (name) void send(() => acts.edit(selected.id, { title: name })); }}>
    <input className={s.rename} autoFocus aria-label={t("projectPages.pageName")} value={draft} maxLength={LIMITS.titleMax} disabled={busy}
      onChange={(event) => setDraft(event.target.value)} />
    <button type="submit" className={s.item} disabled={busy || !name}>{t(busy ? "projectPages.saving" : "projectPages.save")}</button>
  </form>;
}

function IconChoice({ state: { busy, send }, acts, selected }: MenuProps) {
  const t = useT();
  return <div className={s.icons}>
    {PAGE_ICON_KEYS.map((icon) => <button key={icon} type="button" className={s.iconPick} disabled={busy}
      aria-label={t("projectPages.chooseIconLabel", { icon })} onClick={() => void send(() => acts.edit(selected.id, { icon }))}>
      <PageGlyph icon={icon} />
    </button>)}
  </div>;
}

function RemovedPages({ state: { busy, send }, acts, removed, title }: MenuProps) {
  const t = useT();
  return <>
    <span className={s.menuHead}>{t("projectPages.recentlyRemovedHint")}</span>
    {removed.length === 0 && <span className={s.empty}>{t("projectPages.noRemovedPages")}</span>}
    {removed.map((item) => <button key={item.pageId} type="button" role="menuitem" className={s.item} disabled={busy}
      onClick={() => void send(() => acts.restore(item.pageId))}>{t("projectPages.restore")} · {title(item.page!)}</button>)}
  </>;
}

function MenuItem({ onClick, disabled, danger, children }: { onClick: () => void; disabled: boolean; danger?: boolean; children: string }) {
  return <button type="button" role="menuitem" className={s.item} data-danger={danger} disabled={disabled} onClick={onClick}>{children}</button>;
}

type Choices = ReturnType<typeof pageRowMenu>;

function PageActions({ choices, ...props }: MenuProps & { choices: Choices }) {
  const { state: { menu, setMenu, setDraft, busy, send }, acts, pages, selected, title, onRemoved } = props;
  const t = useT();
  const at = pages.findIndex((page) => page.id === selected.id);
  const open = (section: NonNullable<typeof menu.section>) => setMenu({ ...menu, section });
  const rename = () => { setDraft(title(selected)); open("rename"); };
  return <>
    <MenuItem disabled={busy || !choices.rename} onClick={rename}>{t("projectPages.renamePage")}</MenuItem>
    <MenuItem disabled={busy || !choices.icon} onClick={() => open("icons")}>{t("projects.sbIcon")}</MenuItem>
    <MenuItem disabled={busy || !choices.moveUp} onClick={() => void send(() => acts.move(selected.id, pages[at - 1].id))}>{t("projectPages.moveUp")}</MenuItem>
    <MenuItem disabled={busy || !choices.moveDown} onClick={() => void send(() => acts.move(selected.id, pages[at + 2]?.id ?? null))}>
      {t("projectPages.moveDown")}
    </MenuItem>
    <MenuItem disabled={busy || choices.mergeInto.length === 0} onClick={() => open("merge")}>{t("projectPages.mergeInto")}</MenuItem>
    <MenuItem danger disabled={busy || !choices.remove} onClick={() => void send(() => acts.remove(selected.id), onRemoved)}>
      {t("projectPages.removePage")}
    </MenuItem>
    <MenuItem disabled={busy} onClick={() => open("removed")}>{t("projectPages.recentlyRemoved")}</MenuItem>
  </>;
}

/** The open section, or the actions; without the right to edit, `choices` allows none of them. */
function MenuBody(props: MenuProps) {
  const { state: { menu }, pages, selected, title, editor, onMerge } = props;
  const choices = pageRowMenu(pages, selected, { editor });
  if (menu.section === "rename") return <RenameForm {...props} />;
  if (menu.section === "icons") return <IconChoice {...props} />;
  if (menu.section === "removed") return <RemovedPages {...props} />;
  if (menu.section === "merge") {
    return choices.mergeInto.map((target) => <button key={target.id} type="button" role="menuitem" className={s.item} onClick={() => onMerge(target.id)}>
      {title(target)}
    </button>);
  }
  return <PageActions {...props} choices={choices} />;
}

export function LoggedPageMenu({ panel, ...props }: MenuProps & { panel: RefObject<HTMLDivElement | null> }) {
  const { state: { menu, setMenu, busy, error }, selected, title } = props;
  const t = useT();
  return <>
    <button type="button" className={s.scrim} disabled={busy} aria-label={t("common.cancel")} onClick={() => setMenu(null)} />
    <div ref={panel} className={`${s.menu} ${s.loggedMenu}`} role="menu" aria-label={t("projectPages.pageMenuLabel", { page: title(selected) })}
      aria-busy={busy} style={{ "--mx": menu.x + "px", "--my": menu.y + "px" } as React.CSSProperties}>
      <MenuBody {...props} />
      {error && <span className={s.pageError} role="alert">{error}</span>}
    </div>
  </>;
}
