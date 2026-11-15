// What the page header (PageHead, FIL D10) shows for a page, from the page's first tool: the source pill, 'Open in … ↗' and the one primary button.
// A tool with no entry gives the title only. The page's own title is the h1; an entry's `title` is only the fallback.
import type { PageHeadProps } from "@/components/ui/elements/PageHead";
import type { ReducedProject, ToolKind } from "@/features/projects/types";
import type { JiraRow } from "@/features/projects/views";
import type { MessageKey } from "@/i18n";
import { projectRepo } from "@/features/github/repo";
import { filesHead } from "../files/head";

/** The node in the page header where the first tool puts its filter row. */
export const headRowId = (pageId: string): string => "head-row-" + pageId;

type T = (key: MessageKey, params?: Record<string, string | number>) => string;

/** What a head may use: the project, the company's Jira row, words, the rights, and the page's handlers. */
export type HeadProps = {
  p: ReducedProject;
  jira: JiraRow;
  t: T;
  /** Who may add a step: the primary buttons that change things are hidden for everyone else. */
  editor: boolean;
  /** The page's own title. */
  title: string;
  onAddStep: () => void;
  /** The Files page: its list reads these as window events (a part of the Files page, not of the page header). */
  onFilesUpload: () => void;
  onFilesSource: () => void;
  /** Who may append project.linked (the lead or a manager): the verdict of the real rights, never the addStep one (plan DEV D15). */
  canConnect: boolean;
  /** Opens the Connect dialog of the Development tool on this page; the page scopes the event by project, page and tool. */
  onDevConnect: () => void;
};

/** The Jira pill and 'Open in Jira ↗' of a step tool: only while the project's JiraRow is synced (D10). */
function jiraHead({ jira, t, title, editor, onAddStep }: HeadProps): PageHeadProps {
  const synced = jira.state === "synced";
  return {
    title,
    ...(synced ? {
      source: { system: "jira", label: t("projectPages.tagJira"), ...(jira.projectKey ? { key: jira.projectKey } : {}), ...(jira.chip ? { syncedAt: jira.chip.text } : {}), state: jira.chip?.tone === "problem" ? "problem" as const : jira.chip?.tone === "sending" ? "syncing" as const : "ok" as const },
      ...(jira.siteUrl ? { open: { label: t("projectPages.openInJira"), href: jira.projectKey ? `${jira.siteUrl.replace(/\/$/, "")}/browse/${encodeURIComponent(jira.projectKey)}` : jira.siteUrl } } : {}),
    } : {}),
    ...(editor ? { primary: { label: t("projectPages.addStep"), icon: "+", onClick: onAddStep } } : {}),
  };
}

/** The Development page: GitHub is where its data comes from, so the pill names GitHub and the repository, and never says all data syncs. */
function developmentHead({ p, t, title, canConnect, onDevConnect }: HeadProps): PageHeadProps {
  const repo = projectRepo(p);
  return {
    title,
    ...(repo ? {
      source: { system: "github", label: t("projectDev.headPill"), key: repo.name, state: "ok" as const },
      open: { label: t("projectDev.openInGithub"), href: repo.url },
    } : {}),
    ...(canConnect ? { primary: { label: t("projectDev.headConnect"), onClick: onDevConnect } } : {}),
  };
}

export const TOOL_HEADS: Partial<Record<ToolKind, (c: HeadProps) => PageHeadProps>> = {
  overview: ({ title }) => ({ title }),
  board: jiraHead,
  list: jiraHead,
  calendar: jiraHead,
  timeline: jiraHead,
  milestones: jiraHead,
  development: developmentHead,
  files: ({ p, t, title, editor, onFilesUpload, onFilesSource }) => ({ ...filesHead(p, t, { onUpload: onFilesUpload, canUpload: editor, onOpenSource: onFilesSource }), title }),
};

/** The head of a page: its first tool's entry, or the title only. */
export function headOf(kind: ToolKind | undefined, c: HeadProps): PageHeadProps {
  const entry = kind ? TOOL_HEADS[kind] : undefined;
  return entry ? entry(c) : { title: c.title };
}
