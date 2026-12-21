// The project's pages and their tools: every project.page.* and project.tool.* event.
import type { CaseEvent } from "@/features/cases/events";
import type { ProjectPage, ReducedProject, ToolInstance } from "../types";
import { DEFAULT_PAGES, LIMITS, mergePlan, TOOL_KINDS } from "../pages";

/** Insert at the remembered next sibling, or append when that sibling no longer exists. */
function insertBefore<T extends { id: string }>(items: T[], item: T, before: string | null | undefined): void {
  const at = items.findIndex((x) => x.id === before);
  items.splice(at < 0 ? items.length : at, 0, item);
}

/** Page facts replay independently of visibility; even the Agent tools belong to the stored model. */
export function applyPageEvent(p: ReducedProject, ev: CaseEvent): void {
  const pages = p.pages ??= DEFAULT_PAGES.map((page) => ({ ...page, tools: page.tools.map((tool) => ({ ...tool })) }));
  const pl = ev.payload;
  const day = ev.day | 0;
  p.removed = p.removed.filter((item) => day - item.day <= LIMITS.removedDays);
  const page = pages.find((x) => x.id === pl.pageId);
  const toolPage = pages.find((x) => x.tools.some((tool) => tool.id === pl.toolId));
  const tool = toolPage?.tools.find((x) => x.id === pl.toolId);
  switch (ev.type) {
    case "project.page.added": {
      if (!pl.pageId || page || !pl.title || !pl.icon || !pl.tools) break;
      const tools: ToolInstance[] = pl.tools.map((x) => ({ id: x.toolId, kind: x.kind, title: x.title ?? null, content: x.content ?? null, collapsed: false, rev: 0 }));
      insertBefore(pages, { id: pl.pageId, title: pl.title, icon: pl.icon, tools }, pl.before);
      break;
    }
    case "project.page.edited":
      if (page) {
        if (pl.title !== undefined) page.title = pl.title;
        if (pl.icon !== undefined) page.icon = pl.icon;
      }
      break;
    case "project.page.moved":
      if (page && pl.before !== page.id) {
        pages.splice(pages.indexOf(page), 1);
        insertBefore(pages, page, pl.before);
      }
      break;
    case "project.page.removed":
      if (page && page.id !== "overview" && pages.length > 1) {
        const at = pages.indexOf(page);
        p.removed.push({ page, tool: null, pageId: page.id, before: pages[at + 1]?.id ?? null, day });
        pages.splice(at, 1);
      }
      break;
    case "project.page.restored": {
      const at = p.removed.findIndex((x) => x.page?.id === pl.pageId);
      const item = p.removed[at];
      if (item?.page && !page) {
        insertBefore(pages, item.page, item.before);
        p.removed.splice(at, 1);
      }
      break;
    }
    case "project.tool.added":
      if (page && pl.toolId && pl.kind && TOOL_KINDS.includes(pl.kind as ToolInstance["kind"]) && !tool) {
        insertBefore(page.tools, { id: pl.toolId, kind: pl.kind as ToolInstance["kind"], title: null, collapsed: false, content: null, rev: 0 }, pl.before);
      }
      break;
    case "project.tool.moved": {
      const into = pages.find((x) => x.id === pl.toPageId);
      if (into && tool && toolPage && pl.before !== tool.id) {
        toolPage.tools.splice(toolPage.tools.indexOf(tool), 1);
        insertBefore(into.tools, tool, pl.before);
      }
      break;
    }
    case "project.tool.edited":
      if (tool) {
        if (pl.title !== undefined) tool.title = pl.title;
        if (pl.collapsed !== undefined) tool.collapsed = pl.collapsed;
        if (pl.content !== undefined) { tool.content = pl.content; tool.rev += 1; }
      }
      break;
    case "project.tool.removed":
      if (tool && toolPage) {
        const at = toolPage.tools.indexOf(tool);
        p.removed.push({ page: null, tool, pageId: toolPage.id, before: toolPage.tools[at + 1]?.id ?? null, day });
        toolPage.tools.splice(at, 1);
      }
      break;
    case "project.tool.restored": {
      const at = p.removed.findIndex((x) => x.tool?.id === pl.toolId);
      const item = p.removed[at];
      const into = pages.find((x) => x.id === item?.pageId);
      if (into && item?.tool && !tool) {
        insertBefore(into.tools, item.tool, item.before);
        p.removed.splice(at, 1);
      }
      break;
    }
    case "project.page.merged": {
      const sourcePage = pages.find((x) => x.id === pl.fromPageId);
      const destinationPage = pages.find((x) => x.id === pl.intoPageId);
      if (!sourcePage || !destinationPage || sourcePage === destinationPage || !pl.mergeId || Object.hasOwn(p.merges, pl.mergeId)) break;
      const plan = mergePlan(destinationPage, sourcePage);
      if (plan.refused) break;
      const at = pages.indexOf(sourcePage);
      p.merges[pl.mergeId] = { from: { id: sourcePage.id, title: sourcePage.title, icon: sourcePage.icon, before: pages[at + 1]?.id ?? null }, toolIds: sourcePage.tools.map((x) => x.id) };
      destinationPage.tools.push(...plan.moved);
      pages.splice(at, 1);
      break;
    }
    case "project.page.unmerged": {
      const mergeId = pl.mergeId;
      if (!mergeId || !Object.hasOwn(p.merges, mergeId)) break;
      const { from: originalPage, toolIds } = p.merges[mergeId];
      if (pages.some((x) => x.id === originalPage.id)) break;
      const tools: ToolInstance[] = [];
      for (const id of toolIds) {
        const holder = pages.find((x) => x.tools.some((t) => t.id === id));
        const at = holder?.tools.findIndex((x) => x.id === id) ?? -1;
        if (holder && at >= 0) tools.push(...holder.tools.splice(at, 1));
      }
      const restored: ProjectPage = { id: originalPage.id, title: originalPage.title, icon: originalPage.icon, tools };
      insertBefore(pages, restored, originalPage.before);
      delete p.merges[mergeId];
      break;
    }
  }
}
