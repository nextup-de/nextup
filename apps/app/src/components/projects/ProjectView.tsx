"use client";
// A project keeps its header and state actions while the company chooses pages built from tools
// or the pilot-rc1 tabs. Draft setup and the raiser's progress view keep their own guarded shells.
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { PageSkeleton } from "@/components/dashboard/shared/PageSkeleton";
import { PageHeader } from "@/components/ui/elements";
import type { JiraStatusView } from "@/features/integrations/jira/types";
import type { ReducedProject } from "@/features/projects/types";
import { demoJiraView, isOpenDraft, jiraRowOf, visibleProjectsFor } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import type { ProjectTab } from "@/features/projects/tabs";
import { showsSetup } from "@/features/projects/page-route";
import { PlanDraftLink } from "./agent/PlanDraftLink";
import { DraftView } from "./draft/DraftView";
import { idViewerOf } from "@/components/workspace/viewer";
import { ProjectsOff } from "./parts";
import { ProjectPageView } from "./ProjectPageView";
import { TabView } from "./TabView";
import styles from "./Projects.module.css";

/** `jira`: the company's Jira as the server read it (null: static demo, or no database). `tab`: from ?tab=. */
export function ProjectView({ projectId, jira, tab }: { projectId: string; jira: JiraStatusView | null; tab: ProjectTab }) {
  const viewer = useViewer();
  const { S, ready, demo, flag, href } = useWorkspace();
  const t = useT();
  const page = useSearchParams().get("page");
  if (!ready) return <PageSkeleton kind="list" />;
  if (!flag("projects")) return <ProjectsOff />;
  const p = visibleProjectsFor(S, idViewerOf(viewer), demo).find((x) => x.id === projectId);
  if (!p) {
    return (
      <div className={styles.off}>
        <PageHeader title={t("projects.noSuchTitle")} lede={t("projects.noSuchSub")} />
        <Link href={href("/projects")} className={styles.back}>{t("projects.allProjects")}</Link>
      </div>
    );
  }
  // A draft that has not started opens on its setup ("Getting ready"); its Idea and Files are pages like any project's.
  if (showsSetup(isOpenDraft(p), page)) return <><PlanDraftLink p={p} /><DraftView p={p} /></>;
  return <Project p={p} jira={jira} tab={tab} />;
}

function Project({ p, jira, tab: asked }: { p: ReducedProject; jira: JiraStatusView | null; tab: ProjectTab }) {
  const { serverMode, flag } = useWorkspace();
  const locale = useLocale();
  const [now] = useState(() => Date.now());
  const row = jiraRowOf(p, jira ?? (serverMode ? null : demoJiraView(now)), now, locale);
  // Whoever raised the idea works on its project like the team (an idea and its project are one thing), so the
  // narrowed view for a raiser who is not on the team is no longer shown.
  return (
    <div className={styles.projectPage} data-wide="true">
      {flag("projectPages") ? <ProjectPageView p={p} jira={row} /> : <TabView p={p} jira={row} asked={asked} />}
    </div>
  );
}
