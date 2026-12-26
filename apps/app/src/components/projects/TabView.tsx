"use client";
import { useSearchParams } from "next/navigation";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { Banner, Tabs as TabBar } from "@/components/ui/elements";
import { holdsRole } from "@/features/auth/identity";
import { nextMove } from "@/features/projects/selectors";
import type { ReducedProject } from "@/features/projects/types";
import { moveLabel, type JiraRow } from "@/features/projects/views";
import { useLocale, useT } from "@/i18n/client";
import { PROJECT_TABS, tabQuery, type ProjectTab } from "@/features/projects/tabs";
import { AgentTab } from "./agent/AgentTab";
import { useAgentTab } from "./agent/useAgentTab";
import { HowWeWork } from "./move/HowWeWork";
import { WeeklyUpdate } from "./move/WeeklyUpdate";
import { useProjectHints } from "./draft/useProjectHints";
import { ProjectBoard } from "./ProjectBoard";
import { NextPanel } from "./ProjectNext";
import { ProjectSummary } from "./ProjectSummary";
import { FilesPanel, OriginPanel } from "./ProjectOrigin";
import { BaselinePanel, MeasurePanel, RewardPanel } from "./ProjectMeasure";
import { ActivityPanel, TeamPanel, ToolsPanel } from "./ProjectTeam";
import { useRights } from "./parts";
import { CustomPageView } from "@/components/team-pages/CustomPageView";
import { ideaPagesId, useProjectPages } from "@/components/team-pages/projectPagesPreview";
import { ProjectHeader } from "./ProjectHeader";
import styles from "./Projects.module.css";

/** The pilot-rc1 body, including browser-only pages, stays behind the company flag. */
export function TabView({ p, jira: row, asked }: { p: ReducedProject; jira: JiraRow; asked: ProjectTab }) {
  const { S, tenant } = useWorkspace();
  const { actorUserId, me } = useViewer();
  const t = useT();
  const locale = useLocale();
  const r = useRights(p);
  const planning = p.status === "planning";
  const { stepHints, baseHint } = useProjectHints(p);
  // The Agent tab is there for who may see it; a ?tab=agent that is not theirs opens the Overview.
  const agent = useAgentTab(p, asked === "agent");
  const tab: ProjectTab = asked === "agent" && agent.view === null ? "overview" : asked;
  const move = nextMove(p, S.day);
  // The lead's own move (a manager may act as lead too, but it is not on their desk), or a reward a manager records.
  const mine = move !== null && (move === "reward" ? r.reward : actorUserId !== null && p.leadUserId === actorUserId);
  const escalatedToMe = holdsRole(me, p.escalated?.toRoleId ?? null);
  // A page the team added (?page=, from the sidebar) takes the place of the tabs' content.
  const pageId = useSearchParams().get("page");
  const pagesFrom = p.sources[0] ? ideaPagesId(p.sources[0]) : null; // a project starts with the pages its idea had
  const [pages] = useProjectPages(tenant.slug, p.id, pagesFrom);
  const custom = pageId ? pages.pages.find((x) => x.id === pageId) : undefined;
  const shown: ProjectTab | null = custom ? null : tab;
  return <>
    <div className={styles.top}>
      <ProjectHeader p={p} jira={row} start />
      <Tabs p={p} tab={tab} agent={agent.view !== null} />
    </div>
      {custom && <CustomPageView storeId={p.id} from={pagesFrom} page={custom} editor={r.addStep} />}
      {shown === "overview" && (
        <div className={styles.tabLayout}>
          <div className={styles.tabCards}>
            {(mine || escalatedToMe) && move && (
              <div role="status">
                <Banner tone="info">
                  <span className={styles.yourMoveLabel}>{escalatedToMe && !mine ? t("projects.movedToYou") : t("projects.yourMove")}</span>{" "}
                  {escalatedToMe && !mine ? (p.escalated?.what === "start" ? t("projects.lateStartOnDesk") : t("projects.lateMeasureOnDesk")) : moveLabel(move, locale)}
                </Banner>
              </div>
            )}
            <ProjectSummary p={p} />
            {/* While planned, the start waits for the baseline: it sits where the move says so. */}
            {planning && <BaselinePanel p={p} hint={baseHint} />}
            <NextPanel p={p} />
            {p.status === "running" && <WeeklyUpdate p={p} />}
            <HowWeWork p={p} />
          </div>
          <aside className={styles.tabRail} aria-label={t("projects.railLabel")}>
            <TeamPanel p={p} />
          </aside>
        </div>
      )}
      {shown === "board" && <ProjectBoard p={p} hints={stepHints} jira={row} />}
      {shown === "team" && (
        <div className={styles.tabNarrow}>
          <div className={styles.tabRail}><TeamPanel p={p} /></div>
        </div>
      )}
      {shown === "results" && (
        <div className={styles.tabCards}>
          <BaselinePanel p={p} hint={planning ? baseHint : null} />
          {(p.doneDay !== null || p.measures.length > 0) && <MeasurePanel p={p} />}
          <RewardPanel p={p} />
        </div>
      )}
      {shown === "activity" && (
        <div className={styles.tabCards}>
          <ActivityPanel p={p} />
        </div>
      )}
      {shown === "agent" && agent.view && (
        <div className={styles.tabCards}>
          <AgentTab p={p} view={agent.view} failed={agent.failed} />
        </div>
      )}
      {shown === "files" && (
        <div className={styles.tabLayout}>
          <div className={styles.tabCards}>
            <OriginPanel p={p} />
          </div>
          <aside className={styles.tabRail} aria-label={t("projects.railLabel")}>
            <ToolsPanel p={p} jira={row} />
            <FilesPanel p={p} />
          </aside>
        </div>
      )}
  </>;
}

/** One link per tab; the Board and Team links carry their counts. */
function Tabs({ p, tab, agent }: { p: ReducedProject; tab: ProjectTab; agent: boolean }) {
  const { href } = useWorkspace();
  const t = useT();
  const counts: Partial<Record<ProjectTab, number>> = { board: p.steps.length, team: p.members.length + 1 };
  const items = PROJECT_TABS.filter((k) => k !== "agent" || agent).map((k) => ({
    key: k,
    label: k === "agent" ? t("projectAgent.tab") : t(("projects.tab_" + k) as "projects.tab_overview"),
    href: href("/projects/" + p.id) + tabQuery(k),
    count: counts[k],
  }));
  return <TabBar items={items} current={tab} label={t("projects.tabsLabel")} />;
}
