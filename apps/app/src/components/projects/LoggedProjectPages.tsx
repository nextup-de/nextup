"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { daysLate, ringOf } from "@/features/projects/sidebar";
import { isOpenDraft } from "@/features/projects/views";
import { SETUP_PAGE, showsSetup } from "@/features/projects/page-route";
import { pageRowMenu } from "@/features/projects/page-drag";
import { hasDefaultTitle, LIMITS, PAGE_ICON_KEYS, pagesOf, tabToPage } from "@/features/projects/pages";
import type { MessageKey } from "@/i18n";
import { AddPageDialog } from "./page/AddPageDialog";
import { MergeDialog } from "./page/MergeDialog";
import { usePageActs } from "./page/usePageActs";
import type { ProjectPage, ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { Glide } from "./Glide";
import { SidebarHead } from "./SidebarHead";
import { PageGlyph, RingMark } from "./sidebarIcons";
import { usePageDrag } from "./usePageDrag";
import { usePageMenu } from "./usePageMenu";
import s from "./ProjectsSidebar.module.css";

/** Event-backed project pages. The legacy layer remains shared only by ideas and flag-off projects. */
export function LoggedProjectPages({ p, onBack, agent, editor }: { p: ReducedProject; onBack: () => void; agent: boolean; editor: boolean }) {
  const { S, href } = useDemo();
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const acts = usePageActs(p);
  const pages = pagesOf(p, { agent });
  const base = href("/projects/" + p.id);
  const pageUrl = (id: string) => base + "?page=" + encodeURIComponent(id);
  const requested = params.get("page") ?? tabToPage(params.get("tab") ?? "");
  // A draft that has not started lists its setup first and opens on it (plan SET).
  const setup = isOpenDraft(p);
  const current = showsSetup(setup, params.get("page")) ? SETUP_PAGE : pages.find((page) => page.id === requested)?.id ?? pages[0]?.id;
  const title = (page: ProjectPage) => hasDefaultTitle(page) ? t(page.title as MessageKey) : page.title;
  const { menu, setMenu, draft, setDraft, busy, error, setError, menuPanel, send } = usePageMenu();
  const [adding, setAdding] = useState(false);
  const [merging, setMerging] = useState<{ from: string; into: string } | null>(null);
  const [newPages, setNewPages] = useState<string[]>([]);
  const [removedToast, setRemovedToast] = useState<{ id: string; title: string } | null>(null);
  const { drag, onClickCapture, onPointerMove, finishDrag, cancelDrag, startDrag } = usePageDrag({
    pages, editor, busy, onMove: (id, before) => void send(() => acts.move(id, before)), onMerge: (from, into) => setMerging({ from, into }),
  });
  const selected = pages.find((page) => page.id === menu?.id);
  const choices = selected ? pageRowMenu(pages, selected, { editor }) : null;
  const removed = p.removed.filter((item) => item.page && S.day - item.day <= LIMITS.removedDays && (agent || item.page.tools.every((tool) => tool.kind !== "agent")));
  const late = daysLate(p, S.day);
  return <div className={s.layer}>
    <button type="button" className={s.back} onClick={onBack}><span className={s.slot}>‹</span><span className={s.label}>{t("projects.sbBack")}</span></button>
    <SidebarHead mark={<RingMark ring={ringOf(p.status)} />} title={p.title} status={t(("projects.status_" + p.status) as "projects.status_planning")}
      note={late > 0 ? { text: t("projects.sbLate", { count: late }), tone: "late" } : null} />
    <span className={s.group}>{t("projectPages.pages")}</span>
    <nav className={s.pages} aria-label={t("projectPages.pageNavigationLabel")} aria-busy={busy}
      onClickCapture={onClickCapture}
      onPointerMove={onPointerMove}
      onPointerUp={finishDrag} onPointerCancel={cancelDrag}>
      {setup && <div className={s.pageRow}>
        <Link href={pageUrl(SETUP_PAGE)} className={s.row} draggable={false} aria-current={current === SETUP_PAGE ? "page" : undefined}>
          <span className={s.slot}><span className={s.icon}><PageGlyph icon="checklist" /></span></span>
          <span className={s.label}>{t("projectDraft.progressTitle")}</span>
        </Link>
      </div>}
      {pages.map((page) => <div key={page.id} className={s.pageRow} data-page-id={page.id} data-editor={editor || undefined}
        data-drop={drag?.over === page.id ? drag.intent ?? undefined : undefined} data-dragging={drag?.id === page.id || undefined}
        onPointerDown={(event) => startDrag(event, page.id)}>
        <Link href={pageUrl(page.id)} className={s.row} draggable={false} aria-current={current === page.id ? "page" : undefined}>
          <span className={s.slot}><span className={s.icon}><PageGlyph icon={page.icon} /></span>{editor && <span className={s.grip} title={t("projectPages.dragPageLabel", { page: title(page) })}>⠿</span>}</span>
          <Glide text={title(page)} />
          {newPages.includes(page.id) && <span className={s.newTag}>{t("projectPages.newTag")}</span>}
        </Link>
        {editor && <button type="button" className={s.more} disabled={busy} data-open={menu?.id === page.id || undefined} aria-label={t("projectPages.pageMenuLabel", { page: title(page) })}
          onClick={(event) => { const rect = event.currentTarget.getBoundingClientRect(); setError(null); setMenu({ id: page.id, x: rect.right + 6, y: Math.max(8, Math.min(rect.top, window.innerHeight - 300)) }); }}>⋯</button>}
      </div>)}
      {editor && <button type="button" className={s.row} data-quiet disabled={busy} onClick={() => setAdding(true)}><span className={s.slot}>+</span><span className={s.label}>{t("projectPages.addPage")}</span></button>}
    </nav>
    {drag?.intent && drag.over && <span className={s.dropHint} role="status">{t(drag.intent === "into" ? "projectPages.dropToMerge" : "projectPages.dropToReorder", { count: pages.find((page) => page.id === drag.id)?.tools.length ?? 0, page: title(pages.find((page) => page.id === drag.over)!) })}</span>}
    {!menu && error && <span className={s.pageError} role="alert">{error}</span>}
    {removedToast && <div className={s.pageToast} role="status">{t("projectPages.pageRemoved", { page: removedToast.title })} · <button type="button" disabled={busy} onClick={() => void send(() => acts.restore(removedToast.id), () => setRemovedToast(null))}>{t("projectPages.undo")}</button></div>}
    {menu && selected && choices && <>
      <button type="button" className={s.scrim} disabled={busy} aria-label={t("common.cancel")} onClick={() => setMenu(null)} />
      <div ref={menuPanel} className={`${s.menu} ${s.loggedMenu}`} role="menu" aria-label={t("projectPages.pageMenuLabel", { page: title(selected) })} aria-busy={busy} style={{ "--mx": menu.x + "px", "--my": menu.y + "px" } as React.CSSProperties}>
        {menu.section === "rename" ? <form onSubmit={(event) => { event.preventDefault(); if (draft.trim()) void send(() => acts.edit(selected.id, { title: draft.trim() })); }}>
          <input className={s.rename} autoFocus aria-label={t("projectPages.pageName")} value={draft} maxLength={LIMITS.titleMax} disabled={busy} onChange={(event) => setDraft(event.target.value)} />
          <button type="submit" className={s.item} disabled={busy || !draft.trim()}>{t(busy ? "projectPages.saving" : "projectPages.save")}</button>
        </form> : menu.section === "icons" ? <div className={s.icons}>{PAGE_ICON_KEYS.map((icon) => <button key={icon} type="button" className={s.iconPick} disabled={busy} aria-label={t("projectPages.chooseIconLabel", { icon })} onClick={() => void send(() => acts.edit(selected.id, { icon }))}><PageGlyph icon={icon} /></button>)}</div>
          : menu.section === "merge" ? <>{choices.mergeInto.map((target) => <button key={target.id} type="button" role="menuitem" className={s.item} onClick={() => { setMerging({ from: selected.id, into: target.id }); setMenu(null); }}>{title(target)}</button>)}</>
            : menu.section === "removed" ? <><span className={s.menuHead}>{t("projectPages.recentlyRemovedHint")}</span>{removed.length === 0 && <span className={s.empty}>{t("projectPages.noRemovedPages")}</span>}{removed.map((item) => <button key={item.pageId} type="button" role="menuitem" className={s.item} disabled={busy} onClick={() => void send(() => acts.restore(item.pageId))}>{t("projectPages.restore")} · {title(item.page!)}</button>)}</>
              : <>
                <button type="button" role="menuitem" className={s.item} disabled={busy || !choices.rename} onClick={() => { setDraft(title(selected)); setMenu({ ...menu, section: "rename" }); }}>{t("projectPages.renamePage")}</button>
                <button type="button" role="menuitem" className={s.item} disabled={busy || !choices.icon} onClick={() => setMenu({ ...menu, section: "icons" })}>{t("projects.sbIcon")}</button>
                <button type="button" role="menuitem" className={s.item} disabled={busy || !choices.moveUp} onClick={() => void send(() => acts.move(selected.id, pages[pages.findIndex((page) => page.id === selected.id) - 1].id))}>{t("projectPages.moveUp")}</button>
                <button type="button" role="menuitem" className={s.item} disabled={busy || !choices.moveDown} onClick={() => void send(() => acts.move(selected.id, pages[pages.findIndex((page) => page.id === selected.id) + 2]?.id ?? null))}>{t("projectPages.moveDown")}</button>
                <button type="button" role="menuitem" className={s.item} disabled={busy || choices.mergeInto.length === 0} onClick={() => setMenu({ ...menu, section: "merge" })}>{t("projectPages.mergeInto")}</button>
                <button type="button" role="menuitem" className={s.item} data-danger disabled={busy || !choices.remove} onClick={() => void send(() => acts.remove(selected.id), () => { setRemovedToast({ id: selected.id, title: title(selected) }); if (current === selected.id) router.push(pageUrl(pages.find((page) => page.id !== selected.id)!.id)); })}>{t("projectPages.removePage")}</button>
                <button type="button" role="menuitem" className={s.item} disabled={busy} onClick={() => setMenu({ ...menu, section: "removed" })}>{t("projectPages.recentlyRemoved")}</button>
              </>}
        {error && <span className={s.pageError} role="alert">{error}</span>}
      </div>
    </>}
    <AddPageDialog p={p} open={adding} onClose={() => setAdding(false)} onCreated={(id) => { setNewPages((ids) => [...ids, id]); router.push(pageUrl(id)); }} />
    {merging && <MergeDialog p={p} open fromPageId={merging.from} intoPageId={merging.into} onClose={() => setMerging(null)} onMerged={(id) => router.push(pageUrl(id))} />}
  </div>;
}
