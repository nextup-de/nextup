// The project's pages and their tools: every project.page.* and project.tool.* event, one handler each.
import type { CaseEvent, EventPayload } from "@/features/cases/events";
import type { ProjectPage, ReducedProject, ToolInstance } from "../types";
import { DEFAULT_PAGES, LIMITS, mergePlan, TOOL_KINDS } from "../pages";

/** Insert at the remembered next sibling, or append when that sibling no longer exists. */
function insertBefore<T extends { id: string }>(items: T[], item: T, before: string | null | undefined): void {
  const at = items.findIndex((x) => x.id === before);
  items.splice(at < 0 ? items.length : at, 0, item);
}

/** One page event as a handler gets it: `page`, `tool` and `toolPage` (the page that holds the tool) are the ones it names, when they exist. */
type PageEvent = {
  p: ReducedProject; pages: ProjectPage[]; pl: EventPayload; day: number;
  page: ProjectPage | undefined; tool: ToolInstance | undefined; toolPage: ProjectPage | undefined;
};
type PageHandler = (x: PageEvent) => void;

const pageAdded: PageHandler = ({ pages, pl, page }) => {
  if (!pl.pageId || page || !pl.title || !pl.icon || !pl.tools) return;
  const tools: ToolInstance[] = pl.tools.map((x) => (
    { id: x.toolId, kind: x.kind, title: x.title ?? null, content: x.content ?? null, collapsed: false, rev: 0 }
  ));
  insertBefore(pages, { id: pl.pageId, title: pl.title, icon: pl.icon, tools }, pl.before);
};

const pageEdited: PageHandler = ({ pl, page }) => {
  if (!page) return;
  if (pl.title !== undefined) page.title = pl.title;
  if (pl.icon !== undefined) page.icon = pl.icon;
};

const pageMoved: PageHandler = ({ pages, pl, page }) => {
  if (!page || pl.before === page.id) return;
  pages.splice(pages.indexOf(page), 1);
  insertBefore(pages, page, pl.before);
};

// The overview stays, and so does the last page.
const pageRemoved: PageHandler = ({ p, pages, page, day }) => {
  if (!page || page.id === "overview" || pages.length <= 1) return;
  const at = pages.indexOf(page);
  p.removed.push({ page, tool: null, pageId: page.id, before: pages[at + 1]?.id ?? null, day });
  pages.splice(at, 1);
};

const pageRestored: PageHandler = ({ p, pages, pl, page }) => {
  const at = p.removed.findIndex((x) => x.page?.id === pl.pageId);
  const item = p.removed[at];
  if (!item?.page || page) return;
  insertBefore(pages, item.page, item.before);
  p.removed.splice(at, 1);
};

/** The source page's tools go to the end of the destination; what the source was is kept, so the merge can be undone. */
const pageMerged: PageHandler = ({ p, pages, pl }) => {
  const sourcePage = pages.find((x) => x.id === pl.fromPageId);
  const destinationPage = pages.find((x) => x.id === pl.intoPageId);
  if (!sourcePage || !destinationPage || sourcePage === destinationPage || !pl.mergeId || Object.hasOwn(p.merges, pl.mergeId)) return;
  const plan = mergePlan(destinationPage, sourcePage);
  if (plan.refused) return;
  const at = pages.indexOf(sourcePage);
  p.merges[pl.mergeId] = {
    from: { id: sourcePage.id, title: sourcePage.title, icon: sourcePage.icon, before: pages[at + 1]?.id ?? null },
    toolIds: sourcePage.tools.map((x) => x.id),
  };
  destinationPage.tools.push(...plan.moved);
  pages.splice(at, 1);
};

/** Takes the tools with these ids off whatever page holds them now, in the order given; a tool that is gone is left out. */
function collectTools(pages: ProjectPage[], toolIds: readonly string[]): ToolInstance[] {
  return toolIds.flatMap((id) => {
    const holder = pages.find((x) => x.tools.some((t) => t.id === id));
    return holder ? holder.tools.splice(holder.tools.findIndex((x) => x.id === id), 1) : [];
  });
}

const pageUnmerged: PageHandler = ({ p, pages, pl }) => {
  const mergeId = pl.mergeId;
  if (!mergeId || !Object.hasOwn(p.merges, mergeId)) return;
  const { from: originalPage, toolIds } = p.merges[mergeId];
  if (pages.some((x) => x.id === originalPage.id)) return;
  const restored: ProjectPage = {
    id: originalPage.id, title: originalPage.title, icon: originalPage.icon, tools: collectTools(pages, toolIds),
  };
  insertBefore(pages, restored, originalPage.before);
  delete p.merges[mergeId];
};

const toolAdded: PageHandler = ({ pl, page, tool }) => {
  const kind = pl.kind as ToolInstance["kind"] | undefined;
  if (!page || tool || !pl.toolId || !kind || !TOOL_KINDS.includes(kind)) return;
  insertBefore(page.tools, { id: pl.toolId, kind, title: null, collapsed: false, content: null, rev: 0 }, pl.before);
};

const toolMoved: PageHandler = ({ pages, pl, tool, toolPage }) => {
  const into = pages.find((x) => x.id === pl.toPageId);
  if (!into || !tool || !toolPage || pl.before === tool.id) return;
  toolPage.tools.splice(toolPage.tools.indexOf(tool), 1);
  insertBefore(into.tools, tool, pl.before);
};

const toolEdited: PageHandler = ({ pl, tool }) => {
  if (!tool) return;
  if (pl.title !== undefined) tool.title = pl.title;
  if (pl.collapsed !== undefined) tool.collapsed = pl.collapsed;
  if (pl.content !== undefined) { tool.content = pl.content; tool.rev += 1; }
};

const toolRemoved: PageHandler = ({ p, tool, toolPage, day }) => {
  if (!tool || !toolPage) return;
  const at = toolPage.tools.indexOf(tool);
  p.removed.push({ page: null, tool, pageId: toolPage.id, before: toolPage.tools[at + 1]?.id ?? null, day });
  toolPage.tools.splice(at, 1);
};

const toolRestored: PageHandler = ({ p, pages, pl, tool }) => {
  const at = p.removed.findIndex((x) => x.tool?.id === pl.toolId);
  const item = p.removed[at];
  const into = pages.find((x) => x.id === item?.pageId);
  if (!into || !item?.tool || tool) return;
  insertBefore(into.tools, item.tool, item.before);
  p.removed.splice(at, 1);
};

const PAGE_HANDLERS = new Map<string, PageHandler>([
  ["project.page.added", pageAdded], ["project.page.edited", pageEdited], ["project.page.moved", pageMoved],
  ["project.page.removed", pageRemoved], ["project.page.restored", pageRestored],
  ["project.page.merged", pageMerged], ["project.page.unmerged", pageUnmerged],
  ["project.tool.added", toolAdded], ["project.tool.moved", toolMoved], ["project.tool.edited", toolEdited],
  ["project.tool.removed", toolRemoved], ["project.tool.restored", toolRestored],
]);

/** Page facts replay independently of visibility; even the Agent tools belong to the stored model. */
export function applyPageEvent(p: ReducedProject, ev: CaseEvent): void {
  const pages = p.pages ??= DEFAULT_PAGES.map((page) => ({ ...page, tools: page.tools.map((tool) => ({ ...tool })) }));
  const pl = ev.payload;
  const day = ev.day | 0;
  p.removed = p.removed.filter((item) => day - item.day <= LIMITS.removedDays);
  const page = pages.find((x) => x.id === pl.pageId);
  const toolPage = pages.find((x) => x.tools.some((tool) => tool.id === pl.toolId));
  const tool = toolPage?.tools.find((x) => x.id === pl.toolId);
  PAGE_HANDLERS.get(ev.type)?.({ p, pages, pl, day, page, tool, toolPage });
}
