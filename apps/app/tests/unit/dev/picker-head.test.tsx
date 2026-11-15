import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AddToolMenu } from "@/components/projects/page/AddToolMenu";
import { PageView } from "@/components/projects/page/PageView";
import { headOf, type HeadProps } from "@/components/projects/tools/heads";
import { DEV_CONNECT_EVENT } from "@/features/github/types";
import { addToolOptions } from "@/features/projects/page-view";
import { DEFAULT_PAGES } from "@/features/projects/pages";
import type { ProjectPage, ReducedProject, ToolInstance } from "@/features/projects/types";
import type { JiraRow } from "@/features/projects/views";
import { createT } from "@/i18n";
import { I18nProvider } from "@/i18n/client";

const mocks = vi.hoisted(() => ({ editor: true, linked: true, github: false }));
const heads = vi.hoisted(() => [] as { primary?: { onClick: () => void } }[]);
vi.mock("@/components/ui/elements/PageHead", () => ({ PageHead: (props: { primary?: { label: string; onClick: () => void } }) => { heads.push(props); return props.primary ? `[${props.primary.label}]` : null; } }));
vi.mock("@/components/dashboard/DemoProvider", () => ({ useDemo: () => ({ flag: (key: string) => key === "github" && mocks.github }) }));
vi.mock("@/components/projects/page/usePageActs", () => ({ usePageActs: () => ({}) }));
vi.mock("@/components/projects/parts", () => ({
  useRights: () => ({ addStep: mocks.editor, check: (type: string) => ({ ok: type === "project.linked" ? mocks.linked : mocks.editor }) }),
}));
vi.mock("@/components/projects/draft/useProjectHints", () => ({ useProjectHints: () => ({ stepHints: [] }) }));
vi.mock("@/components/projects/page/ToolSection", () => ({ ToolSection: () => null }));
vi.mock("@/components/projects/page/BrowserPagesImport", () => ({ BrowserPagesImport: () => null }));
vi.mock("@/components/projects/steps/CreateStepDialog", () => ({ CreateStepDialog: () => null }));

const t = createT("en");
const tool: ToolInstance = { id: "t-dev", kind: "development", title: null, collapsed: false, content: null, rev: 0 };
const devPage: ProjectPage = { id: "pg-dev", title: "Development", icon: "box", tools: [tool] };
const off = { state: "off" } as JiraRow;
const link = { system: "github", url: "https://github.com/acme/line-b", key: "", stepId: null, day: 0 };
const withRepo = { id: "pj", title: "P", sync: null, links: [link], steps: [] } as unknown as ReducedProject;
const noRepo = { id: "pj", title: "P", sync: null, links: [], steps: [] } as unknown as ReducedProject;
const props = (p: ReducedProject, over: Partial<HeadProps> = {}): HeadProps => ({ p, jira: off, t, editor: true, title: "Development", onAddStep: () => {}, onFilesUpload: () => {}, onFilesSource: () => {}, canConnect: true, onDevConnect: () => {}, ...over });
const html = (node: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(h(I18nProvider, { locale: "en", children: node }));

beforeEach(() => Object.assign(mocks, { editor: true, linked: true, github: false }));

describe("DEV picker and head", () => {
  it("addToolOptions leaves the development tool out without the github flag and lists it with it", () => {
    const pages = [DEFAULT_PAGES[1]];
    const kinds = (github?: boolean) => addToolOptions(pages, DEFAULT_PAGES[1], { query: "", jiraOn: false, agent: true, ...(github === undefined ? {} : { github }) }).map((o) => o.kind);
    expect(kinds()).not.toContain("development");
    expect(kinds(false)).not.toContain("development");
    expect(kinds(true)).toContain("development");
  });

  it("the add-tool menu lists Development only while the flag is on", () => {
    const menu = () => html(h(AddToolMenu, { p: noRepo, page: DEFAULT_PAGES[1], jira: off, agent: false, index: 1, onClose: vi.fn() }));
    expect(menu()).not.toContain("Development");
    mocks.github = true;
    expect(menu()).toContain("Development");
  });

  it("the head shows the GitHub pill with the repository name, Open in GitHub and + Connect a tool, and never a sync promise", () => {
    const head = headOf("development", props(withRepo));
    expect(head.source).toMatchObject({ system: "github", label: "GitHub", key: "line-b" });
    expect(head.open).toEqual({ label: "Open in GitHub", href: "https://github.com/acme/line-b" });
    expect(head.primary?.label).toBe("+ Connect a tool");
    expect(JSON.stringify(head)).not.toMatch(/sync/i);
  });

  it("with no repository the head is the title and the connect button; without the project.linked right it is the title only", () => {
    const bare = headOf("development", props(noRepo));
    expect(bare.source).toBeUndefined();
    expect(bare.open).toBeUndefined();
    expect(bare.primary?.label).toBe("+ Connect a tool");
    const viewer = headOf("development", props(withRepo, { canConnect: false }));
    expect(viewer.primary).toBeUndefined();
    expect(viewer.source).toMatchObject({ system: "github" });
  });

  it("the page asks the project.linked verdict, not the add-step one, for the connect button", () => {
    mocks.editor = true;
    mocks.linked = false;
    expect(html(h(PageView, { p: withRepo, page: devPage, jira: off, agent: false }))).not.toContain("Connect a tool");
    mocks.editor = false;
    mocks.linked = true;
    expect(html(h(PageView, { p: withRepo, page: devPage, jira: off, agent: false }))).toContain("Connect a tool");
  });

  it("the connect button sends an event scoped by project, page and tool", () => {
    const seen: unknown[] = [];
    vi.stubGlobal("window", { dispatchEvent: (e: { detail: unknown }) => { seen.push(e.detail); return true; } });
    vi.stubGlobal("CustomEvent", class { detail: unknown; constructor(public type: string, init: { detail: unknown }) { this.detail = init.detail; } });
    try {
      html(h(PageView, { p: withRepo, page: devPage, jira: off, agent: false }));
      heads.at(-1)!.primary!.onClick();
    } finally {
      vi.unstubAllGlobals();
    }
    expect(seen).toEqual([{ projectId: "pj", pageId: "pg-dev", toolId: "t-dev" }]);
  });
});
