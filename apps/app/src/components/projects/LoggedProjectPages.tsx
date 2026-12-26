"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useWorkspace } from "@/components/workspace/contexts";
import { daysLate, ringOf } from "@/features/projects/sidebar";
import { isOpenDraft } from "@/features/projects/views";
import { SETUP_PAGE, showsSetup } from "@/features/projects/page-route";
import { hasDefaultTitle, LIMITS, pagesOf, tabToPage } from "@/features/projects/pages";
import type { MessageKey } from "@/i18n";
import { AddPageDialog } from "./page/AddPageDialog";
import { MergeDialog } from "./page/MergeDialog";
import { usePageActs } from "./page/usePageActs";
import type { ProjectPage, ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { Glide } from "./Glide";
import { LoggedPageMenu } from "./LoggedPageMenu";
import { SidebarHead } from "./SidebarHead";
import { PageGlyph } from "@/components/team-pages/PageGlyph";
import { RingMark } from "./sidebarIcons";
import { usePageDrag } from "./usePageDrag";
import { usePageMenu } from "./usePageMenu";
import s from "./ProjectsSidebar.module.css";

type Drag = ReturnType<typeof usePageDrag>;

/** A page's link in the list; the page that is open is marked. */
function PageLink({ url, current, children }: { url: string; current: boolean; children: React.ReactNode }) {
  return <Link href={url} className={s.row} draggable={false} aria-current={current ? "page" : undefined}>{children}</Link>;
}

function SetupRow({ url, current }: { url: string; current: boolean }) {
  const t = useT();
  return <div className={s.pageRow}>
    <PageLink url={url} current={current}>
      <span className={s.slot}><span className={s.icon}><PageGlyph icon="checklist" /></span></span>
      <span className={s.label}>{t("projectDraft.progressTitle")}</span>
    </PageLink>
  </div>;
}

/** One page: its link and, for an editor, the grip to drag it and the ⋯ of its menu. */
function PageRow({ page, name, url, current, isNew, editor, busy, menuOpen, drag, onGrab, onMenu }: {
  page: ProjectPage; name: string; url: string; current: boolean; isNew: boolean; editor: boolean; busy: boolean; menuOpen: boolean;
  drag: Drag["drag"]; onGrab: Drag["startDrag"]; onMenu: (at: { x: number; y: number }) => void;
}) {
  const t = useT();
  const openMenu = (event: React.MouseEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    onMenu({ x: rect.right + 6, y: Math.max(8, Math.min(rect.top, window.innerHeight - 300)) });
  };
  return <div className={s.pageRow} data-page-id={page.id} data-editor={editor || undefined}
    data-drop={drag?.over === page.id ? drag.intent ?? undefined : undefined} data-dragging={drag?.id === page.id || undefined}
    onPointerDown={(event) => onGrab(event, page.id)}>
    <PageLink url={url} current={current}>
      <span className={s.slot}>
        <span className={s.icon}><PageGlyph icon={page.icon} /></span>
        {editor && <span className={s.grip} title={t("projectPages.dragPageLabel", { page: name })}>⠿</span>}
      </span>
      <Glide text={name} />
      {isNew && <span className={s.newTag}>{t("projectPages.newTag")}</span>}
    </PageLink>
    {editor && <button type="button" className={s.more} disabled={busy} data-open={menuOpen || undefined}
      aria-label={t("projectPages.pageMenuLabel", { page: name })} onClick={openMenu}>⋯</button>}
  </div>;
}

/** What letting go would do: merge the dragged page into the one under it, or move it there. */
function DropHint({ drag, pages, title }: { drag: Drag["drag"]; pages: ProjectPage[]; title: (page: ProjectPage) => string }) {
  const t = useT();
  if (!drag?.intent || !drag.over) return null;
  const tools = pages.find((page) => page.id === drag.id)?.tools.length ?? 0;
  const over = title(pages.find((page) => page.id === drag.over)!);
  return <span className={s.dropHint} role="status">
    {t(drag.intent === "into" ? "projectPages.dropToMerge" : "projectPages.dropToReorder", { count: tools, page: over })}
  </span>;
}

/** The pages of the project, their addresses, and which one is open. */
function usePageList(p: ReducedProject, agent: boolean) {
  const { S, href } = useWorkspace();
  const t = useT();
  const params = useSearchParams();
  const pages = pagesOf(p, { agent });
  const base = href("/projects/" + p.id);
  const requested = params.get("page") ?? tabToPage(params.get("tab") ?? "");
  // A draft that has not started lists its setup first and opens on it.
  const setup = isOpenDraft(p);
  return {
    pages, setup,
    pageUrl: (id: string) => base + "?page=" + encodeURIComponent(id),
    current: showsSetup(setup, params.get("page")) ? SETUP_PAGE : pages.find((page) => page.id === requested)?.id ?? pages[0]?.id,
    title: (page: ProjectPage) => (hasDefaultTitle(page) ? t(page.title as MessageKey) : page.title),
    removed: p.removed.filter((item) => item.page && S.day - item.day <= LIMITS.removedDays
      && (agent || item.page.tools.every((tool) => tool.kind !== "agent"))),
    late: daysLate(p, S.day),
  };
}

/** Event-backed project pages. The legacy layer remains shared only by ideas and flag-off projects. */
export function LoggedProjectPages({ p, onBack, agent, editor }: { p: ReducedProject; onBack: () => void; agent: boolean; editor: boolean }) {
  const t = useT();
  const router = useRouter();
  const acts = usePageActs(p);
  const { pages, setup, pageUrl, current, title, removed, late } = usePageList(p, agent);
  const { menuPanel, menu, ...menuState } = usePageMenu();
  const { setMenu, busy, error, setError, send } = menuState;
  const [adding, setAdding] = useState(false);
  const [merging, setMerging] = useState<{ from: string; into: string } | null>(null);
  const [newPages, setNewPages] = useState<string[]>([]);
  const [removedToast, setRemovedToast] = useState<{ id: string; title: string } | null>(null);
  const { drag, onClickCapture, onPointerMove, finishDrag, cancelDrag, startDrag } = usePageDrag({
    pages, editor, busy, onMove: (id, before) => void send(() => acts.move(id, before)), onMerge: (from, into) => setMerging({ from, into }),
  });
  const selected = pages.find((page) => page.id === menu?.id);
  const afterRemoval = (page: ProjectPage) => {
    setRemovedToast({ id: page.id, title: title(page) });
    if (current === page.id) router.push(pageUrl(pages.find((other) => other.id !== page.id)!.id));
  };
  return <div className={s.layer}>
    <button type="button" className={s.back} onClick={onBack}>
      <span className={s.slot}>‹</span><span className={s.label}>{t("projects.sbBack")}</span>
    </button>
    <SidebarHead mark={<RingMark ring={ringOf(p.status)} />} title={p.title} status={t(("projects.status_" + p.status) as "projects.status_planning")}
      note={late > 0 ? { text: t("projects.sbLate", { count: late }), tone: "late" } : null} />
    <span className={s.group}>{t("projectPages.pages")}</span>
    <nav className={s.pages} aria-label={t("projectPages.pageNavigationLabel")} aria-busy={busy}
      onClickCapture={onClickCapture}
      onPointerMove={onPointerMove}
      onPointerUp={finishDrag} onPointerCancel={cancelDrag}>
      {setup && <SetupRow url={pageUrl(SETUP_PAGE)} current={current === SETUP_PAGE} />}
      {pages.map((page) => <PageRow key={page.id} page={page} name={title(page)} url={pageUrl(page.id)} current={current === page.id}
        isNew={newPages.includes(page.id)} editor={editor} busy={busy} menuOpen={menu?.id === page.id} drag={drag} onGrab={startDrag}
        onMenu={(at) => { setError(null); setMenu({ id: page.id, ...at }); }} />)}
      {editor && <button type="button" className={s.row} data-quiet disabled={busy} onClick={() => setAdding(true)}>
        <span className={s.slot}>+</span><span className={s.label}>{t("projectPages.addPage")}</span>
      </button>}
    </nav>
    <DropHint drag={drag} pages={pages} title={title} />
    {!menu && error && <span className={s.pageError} role="alert">{error}</span>}
    {removedToast && <div className={s.pageToast} role="status">
      {t("projectPages.pageRemoved", { page: removedToast.title })}{" · "}
      <button type="button" disabled={busy} onClick={() => void send(() => acts.restore(removedToast.id), () => setRemovedToast(null))}>
        {t("projectPages.undo")}
      </button>
    </div>}
    {menu && selected && <LoggedPageMenu panel={menuPanel} state={{ ...menuState, menu }} acts={acts} pages={pages} selected={selected} removed={removed}
      title={title} editor={editor} onRemoved={() => afterRemoval(selected)}
      onMerge={(into) => { setMerging({ from: selected.id, into }); setMenu(null); }} />}
    <AddPageDialog p={p} open={adding} onClose={() => setAdding(false)}
      onCreated={(id) => { setNewPages((ids) => [...ids, id]); router.push(pageUrl(id)); }} />
    {merging && <MergeDialog p={p} fromPageId={merging.from} intoPageId={merging.into} onClose={() => setMerging(null)}
      onMerged={(id) => router.push(pageUrl(id))} />}
  </div>;
}
