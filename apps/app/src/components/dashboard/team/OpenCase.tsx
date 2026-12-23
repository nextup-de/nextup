"use client";
// The case open on the dashboard, on a wide screen (DashboardView): the idea with its moves and history, or the
// idea's page the projects sidebar picked (its files, its chats, one its people added), and the chats beside it.
import { IdeaFolderView } from "@/components/projects/files/IdeaFolderView";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { useT } from "@/i18n/client";
import type { ReducedCase } from "@/features/cases/reducer";
import s from "./Overview.module.css";
import { OverviewIdea, type OverviewIdeaProps } from "./OverviewIdea";
import { CustomPageView } from "@/components/projects/CustomPageView";
import { IdeaFilesView } from "@/components/projects/files/IdeaFilesView";
import { CaseDetailView } from "@/components/dashboard/shared/CaseDetailView";
import { CasePlanPanel } from "@/components/agent/CasePlanPanel";
import { ideaPagesId, type useProjectPages } from "@/components/projects/projectPagesPreview";
import { mayEditIdeaPages } from "@/features/projects/sidebar";
import type { IdeaProps } from "@/components/dashboard/leader/IdeaParts";
import { IdeaMove } from "@/components/cases/IdeaMove";
import { IdeaSide } from "@/components/cases/IdeaSide";
import { IdeaClosed } from "./IdeaClosed";

type Props = {
  c: ReducedCase; ideaProps: OverviewIdeaProps; chats: React.ReactNode; pop: React.ReactNode;
  pageParam: string | null; ideaPages: ReturnType<typeof useProjectPages>[0];
  inPage: boolean; raiserInactive: boolean; deskItem: IdeaProps | null; paneRef: React.RefObject<HTMLDivElement | null>;
};

export function OpenCase({ c, ideaProps, chats, pop, pageParam, ideaPages, inPage, raiserInactive, deskItem, paneRef }: Props) {
  const t = useT();
  const { flag, serverMode } = useWorkspace();
  const { me } = useViewer();
  const addedPage = pageParam ? ideaPages.pages.find((x) => x.id === pageParam) : undefined;
  const view = addedPage ? "added" : pageParam === "files" || pageParam === "chats" ? pageParam : "idea";
  const editsPages = mayEditIdeaPages({ userId: me.userId });
  return (
    <div className={s.root} data-open="true" data-view={view} data-in-page={inPage || undefined}>
      <div className={s.div20}>
        {view !== "chats" && (
          <div className={s.div21} ref={paneRef}>
            {/* An idea never looks like a project (Kevin, 16 Nov 2026): it says what it is and that it is not a project yet. */}
            {view === "idea" && (inPage ? <p className={s.kindOrigin}>{t("team.ideaKindOrigin")}</p> : <IdeaClosed c={c} />)}
            {/* "Your move" beside the idea (DESIGN_RULES §9): the one place for every move on it, the desk's decision as the inbox has it,
                an approver's vote, the raiser's answer or resend. A project's own Idea page (inPage) is its origin and stays read only. */}
            {view === "idea" && (inPage ? <OverviewIdea key={c.id} {...ideaProps} /> : (
              <div className={s.ideaGrid}>
                <div className={s.ideaMain}>
                  <OverviewIdea key={c.id} {...ideaProps} />
                  {/* The idea's one page (Kevin, 16 Nov 2026): under the card, what only the case view had - the approval line,
                      routing, cost and the history. */}
                  <CaseDetailView key={"case-" + c.id} caseId={c.id} raiserInactive={raiserInactive} embedded />
                  <CasePlanPanel caseId={c.id} />
                </div>
                <aside className={s.ideaSide}><IdeaMove key={"move-" + c.id} c={c} desk={deskItem} /></aside>
                {/* From the feed and History (Paper "Progress · idea · Progress page"): under the moves, after the idea on a narrow screen. */}
                <div className={s.ideaMore}><IdeaSide key={"side-" + c.id} c={c} /></div>
              </div>
            ))}
            {/* The idea's own SharePoint folder, read as the viewer (Kevin, 1 Dec 2026); without one, or in the demo, what was raised with it. */}
            {view === "files" && (serverMode && c.folder ? <IdeaFolderView caseId={c.id} folder={c.folder} /> : <IdeaFilesView items={ideaProps.files} folder={c.folder} />)}
            {view === "added" && addedPage && <CustomPageView storeId={ideaPagesId(c.id)} page={addedPage} editor={editsPages} />}
          </div>
        )}
        {/* In the projects frame Chats is a page of its own that people add; elsewhere it stays beside the idea. */}
        {!inPage && (view === "chats" || !flag("projects")) && chats}
      </div>
      {pop}
    </div>
  );
}
