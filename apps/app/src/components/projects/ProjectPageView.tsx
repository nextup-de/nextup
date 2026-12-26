"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { PageHeader } from "@/components/ui/elements";
import type { ReducedProject } from "@/features/projects/types";
import { isOpenDraft, type JiraRow } from "@/features/projects/views";
import { useT } from "@/i18n/client";
import { pendingInviteOf } from "@/features/projects/draft";
import { pagesOf } from "@/features/projects/pages";
import { pageIdFor } from "@/features/projects/page-route";
import { IdeaTool } from "./tools/IdeaTool";
import { PageView } from "./page/PageView";
import { useAgentTab } from "./agent/useAgentTab";
import { InvitePanel } from "./draft/DraftInvites";
import { MoveBanner } from "./MoveBanner";
import { ProjectHeader } from "./ProjectHeader";
import { useRights } from "./parts";
import styles from "./Projects.module.css";

/** The project head (title, (i), start/stop) sits only on the page that carries the overview or the idea;
 *  every other page has its own title, so it keeps a link back to all projects. */
export function ProjectPageView({ p, jira }: { p: ReducedProject; jira: JiraRow }) {
  const { href } = useWorkspace();
  const { actorUserId } = useViewer();
  const t = useT();
  const query = useSearchParams();
  const agent = useAgentTab(p, false);
  const pages = pagesOf(p, { agent: agent.view !== null });
  const pageId = pageIdFor(pages, { page: query.get("page"), tab: query.get("tab") });
  const page = pages.find((page) => page.id === pageId);
  // The Idea page on its own is the idea itself, as the idea's page shows it: no tool frame around it.
  const ideaOnly = page?.tools.length === 1 && page.tools[0].kind === "idea";
  // An open draft starts and stops from its setup (Getting ready), so its other pages carry the title alone.
  const draft = isOpenDraft(p);
  // The project's own head (title, Manage, ⓘ) sits on the Idea page and on the Overview, at every stage: the project's title once,
  // the page's own name in the side view only (DESIGN_RULES §9). The Overview holds the viewer's next move as one card (NextMove);
  // the Idea page points to it.
  const overview = pages.find((x) => x.tools.some((tool) => tool.kind === "overview")) ?? null;
  const onOverview = page !== undefined && page.id === overview?.id;
  const home = !draft && (onOverview || (page?.tools.some((tool) => tool.kind === "idea") ?? false));
  // An invitation is answered in the Team tool; a project without one answers it on its home page (the inbox link lands there).
  const answerHere = home && pendingInviteOf(p, actorUserId) !== null && !pages.some((x) => x.tools.some((tool) => tool.kind === "team"));
  return <>
    <div className={styles.top} data-back-only={!home && !draft ? "" : undefined}>
      {home ? <ProjectHeader p={p} jira={jira} />
        : draft ? <div className={styles.hero}><PageHeader title={p.title} /></div>
          : <div className={styles.hero}><Link href={href("/projects")} className={styles.back}>{t("projects.backToAll")}</Link></div>}
    </div>
    {page && <>
      {home && !onOverview && <MoveBanner p={p} overviewId={overview?.id ?? null} />}
      {answerHere && <InvitePanel p={p} />}
      {ideaOnly ? <IdeaTool p={p} tool={page.tools[0]} page={page} jira={jira} editor={false} hints={[]} />
        : <PageView key={p.id + ":" + page.id} p={p} page={page} jira={jira} agent={agent.view !== null} titled={!(home && page.tools[0]?.kind === "overview")} />}
    </>}
  </>;
}
