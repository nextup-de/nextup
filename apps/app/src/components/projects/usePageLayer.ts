"use client";
// The state of the sidebar's older page layer (ideas and flag-off projects): its stored pages, the open menu, the row
// being renamed and the row being dragged, and what adding, moving, hiding and deleting a page do.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useWorkspace } from "@/components/workspace/contexts";
import {
  addTab, removeTab, shownTabs, addPage, movePage, pageList, removePage, updatePage,
  type PageEntry, type PageIcon, type PageKind,
} from "@/features/projects/sidebar";
import { useT } from "@/i18n/client";
import { newPageId, useProjectPages } from "./projectPagesPreview";

export type Menu = { kind: "add" } | { kind: "page"; id: string; icons: boolean; sure: boolean } | { kind: "tab"; id: string; sure: boolean };
export type TabInfo = { label: string; icon: React.ReactNode; count?: number };

export function usePageLayer({ storeId, from, baseTabs, extraTabs, base, pageUrl, current, tabUrl }: {
  storeId: string; from: string | null; baseTabs: readonly string[]; extraTabs: readonly string[]; base: string; pageUrl: (id: string) => string; current: string;
  tabUrl: (key: string) => string;
}) {
  const { tenant } = useWorkspace();
  const t = useT();
  const router = useRouter();
  const [pages, setPages] = useProjectPages(tenant.slug, storeId, from);
  const tabs = shownTabs(pages, baseTabs, extraTabs);
  const addable = extraTabs.filter((k) => !tabs.includes(k));
  const entries = pageList(pages, tabs);
  const currentKey = pages.pages.some((x) => x.id === current) || tabs.includes(current) ? current : tabs[0];
  const [menu, setMenu] = useState<(Menu & { x: number; y: number }) | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; over: string | null; before: boolean } | null>(null);
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);
  const urlOf = (e: PageEntry) => (e.kind === "tab" ? tabUrl(e.key) : pageUrl(e.page.id));
  const keyOf = (e: PageEntry) => (e.kind === "tab" ? e.key : e.page.id);

  const openMenu = (m: Menu, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setMenu({ ...m, x: r.right + 6, y: m.kind === "add" ? Math.max(8, r.bottom - 300) : r.top });
  };
  const add = (kind: PageKind) => {
    const id = newPageId();
    setPages((st) => addPage(st, kind, id, t(("projects.kind_" + kind) as "projects.kind_page"), tabs));
    setMenu(null);
    setRenaming(id);
    router.push(pageUrl(id));
  };
  const addStandard = (key: string) => {
    setPages((st) => addTab(st, key, tabs));
    setMenu(null);
    router.push(tabUrl(key));
  };
  const drop = () => {
    if (!drag?.over) return setDrag(null);
    const keys = entries.map(keyOf);
    const at = keys.indexOf(drag.over);
    const before = drag.before ? drag.over : keys[at + 1] ?? null;
    setPages((st) => movePage(st, drag.id, before === drag.id ? keys[at + 2] ?? null : before, tabs));
    setDrag(null);
  };
  const hideTab = (id: string) => {
    setPages((st) => removeTab(st, id));
    setMenu(null);
    if (currentKey === id) router.push(base);
  };
  const deletePage = (id: string) => {
    setPages((st) => removePage(st, id));
    setMenu(null);
    if (currentKey === id) router.push(base);
  };
  const rename = (id: string, title: string | null) => { if (title !== null) setPages((st) => updatePage(st, id, { title })); setRenaming(null); };
  const setIcon = (id: string, icon: PageIcon) => { setPages((st) => updatePage(st, id, { icon })); setMenu(null); };

  return { addable, entries, currentKey, menu, setMenu, renaming, setRenaming, drag, setDrag, urlOf, keyOf, openMenu, add, addStandard, drop, hideTab, deletePage, rename, setIcon };
}
