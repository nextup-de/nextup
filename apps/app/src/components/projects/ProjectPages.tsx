"use client";
// Layer 2 of the Projects sidebar for an open project: the event-backed pages (flag projectPages) or the older page layer.
import { useSearchParams } from "next/navigation";
import { useWorkspace } from "@/components/workspace/contexts";
import { PROJECT_TABS, projectTabOf, tabQuery, type ProjectTab } from "@/features/projects/tabs";
import { daysLate, ringOf } from "@/features/projects/sidebar";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { useRights } from "./parts";
import { ideaPagesId } from "@/components/team-pages/projectPagesPreview";
import { useAgentTab } from "./agent/useAgentTab";
import { LoggedProjectPages } from "./LoggedProjectPages";
import { PageLayer } from "./PageLayer";
import { SidebarHead } from "./SidebarHead";
import { TabIcon } from "@/components/team-pages/PageGlyph";
import { RingMark } from "./sidebarIcons";

export function ProjectPages({ p, onBack }: { p: ReducedProject; onBack: () => void }) {
  const { S, href, flag } = useWorkspace();
  const t = useT();
  const params = useSearchParams();
  const editor = useRights(p).addStep; // the project's team (lead, members, a manager); viewers only read
  const late = daysLate(p, S.day);
  const base = href("/projects/" + p.id);
  const counts: Partial<Record<ProjectTab, number>> = { board: p.steps.length, team: p.members.length + 1 };
  const source = p.sources[0] ?? null;
  // The Agent tab only for who may see it, as on the page's own strip of tabs.
  const agent = useAgentTab(p, false).view !== null;
  if (flag("projectPages")) return <LoggedProjectPages key={p.id} p={p} onBack={onBack} agent={agent} editor={editor} />;
  const tabs = PROJECT_TABS.filter((k) => k !== "agent" || agent);
  return (
    <PageLayer storeId={p.id} from={source ? ideaPagesId(source) : null} tabs={tabs} base={base} pageUrl={(id) => base + "?page=" + id} editor={editor}
      current={params.get("page") ?? projectTabOf(params.get("tab") ?? undefined)}
      tabUrl={(k) => base + tabQuery(k as ProjectTab)}
      tabInfo={(k) => ({ label: k === "agent" ? t("projectAgent.tab") : t(("projects.tab_" + k) as "projects.tab_overview"), icon: <TabIcon k={k} />, count: counts[k as ProjectTab] })}
      back={t("projects.sbBack")} onBack={onBack}
      head={<SidebarHead mark={<RingMark ring={ringOf(p.status)} />} title={p.title} status={t(("projects.status_" + p.status) as "projects.status_planning")}
        note={late > 0 ? { text: t("projects.sbLate", { count: late }), tone: "late" } : null} />} />
  );
}
