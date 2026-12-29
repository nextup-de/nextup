"use client";
// One case, opened on the dashboard: the left half of the Claude Design handoff "Overview", its
// markup and classes 1:1 (dc-convert -> Overview.module.css). The head card (meta, title, the five
// steps, whose desk and how much of the promise is used), then Idea | AI: the idea as it was raised
// and its revisions, or the five scores - one opens into its reasoning - and what the AI found.
// Props in, JSX out. Who raised it may edit it until it is decided: double-click a section (the title,
// the text, Affects, Context) to edit that one, or the pencil for all of them. The title and the text go
// out as the next version (case.revised); Affects and Context are a stand-in until they have an event.
import { useState } from "react";
import { useT } from "@/i18n/client";
import type { OverviewStep } from "@/features/cases/rows";
import type { DeskLabel } from "@/features/overview/rows";
import type { IdeaBrief } from "@/features/ideas/brief";
import type { IdeaChanges, IdeaContent, PageChanges } from "@/features/ideas/edits";
import { IdeaSections, useIdeaEditor, type IdeaWho } from "@/components/cases/idea-edit/IdeaPage";
import s from "./Overview.module.css";
import { useIdeaDraft } from "./useIdeaDraft";
import { IdeaHead } from "./IdeaHead";
import { IdeaModeBar } from "./IdeaModeBar";
import { IdeaText } from "./IdeaText";
import { IdeaExtras } from "./IdeaExtras";
import { OverviewAi } from "./OverviewAi";

export type IdeaMode = "idea" | "ai";
type IdeaFile = { name: string; ext: string; meta: string };
export type OverviewIdeaProps = {
  id: string;
  title: string;
  raised: string; // "26 Sept"
  dept: string; // "Production, Line 3" (and who raised it, when it is not the viewer)
  steps: OverviewStep[];
  desk: DeskLabel;
  wait: { text: string; pct: number; tone: "open" | "late" | "done" };
  /** The viewer holds the desk: the card leaves the "On the desk of" row out, the steps below say what is next (Paper "KEEP · Inbox idea"). */
  deskBelow?: boolean;
  /** Under the stage line, in place of the desk row: what came back to the raiser and what they can do (components/cases/RaiserStatus). */
  status?: React.ReactNode;
  /** Last in the head card, under the stage line: the steps before the yes (components/cases/IdeaSteps), one card with the title. */
  below?: React.ReactNode;
  brief: IdeaBrief;
  files: IdeaFile[];
  added: { text: string; when: string }[]; // new information since it was raised
  versions: { n: number; when: string; title: string }[]; // the raiser's revisions, oldest first; empty with one
  mode: IdeaMode;
  onMode: (m: IdeaMode) => void;
  /** None: the idea is a page of its project and has no close button. */
  onClose?: () => void;
  // On a phone (OverviewPhone) the same page without the close button (the bar has back), and the
  // scores as a row of rings - a tap opens the reasoning in a sheet (onOpenScore).
  variant?: "desk" | "phone";
  /** As a page of its project (tools/IdeaTool): the project's head above already says the title, and its (i) who raised it and
   *  when, so the card starts at the stages. */
  inProject?: boolean;
  onOpenScore?: (i: number) => void;
  /** The people on it, before the decision: where a saved edit goes (null: read only). */
  edit?: { onSave: (changes: IdeaChanges) => void } | null;
  /**
   * In the projects frame (Paper "Idea · editing"): the idea's parts in the raise card's order, Who last and
   * read only, edited the raise card's way (components/cases/idea-edit/IdeaPage). Everything else stays as it is.
   */
  page?: { content: IdeaContent; who: IdeaWho; depts: readonly string[]; nextVersion: number; onSave: ((changes: PageChanges) => void) | null } | null;
};

const NO_CONTENT: IdeaContent = { title: "", description: "", affects: [], context: "", lines: [], files: [], worth: null, routedAs: null };

export function OverviewIdea(p: OverviewIdeaProps) {
  const t = useT();
  const { brief } = p;
  const [openScore, setOpenScore] = useState<number | null>(null);
  const ed = useIdeaEditor(p.page?.content ?? NO_CONTENT, p.page?.onSave ?? null);
  const affects = [...brief.depts.map((d) => d.name), ...brief.people.map((x) => x.name)];
  const d = useIdeaDraft(p, affects, ed);
  const editable = !!p.edit && p.mode === "idea" ? t("team.ideaDoubleClick") : undefined; // the hint on what may be double-clicked
  // Why each team or person is affected, where the raise page's analysis said so.
  const whyOf = (name: string) => [...brief.depts, ...brief.people].find((x) => x.name === name)?.why ?? null;
  const phone = p.variant === "phone";
  const view = p.mode;

  // The raiser's versions and what was added since: after the attachments, in either layout.
  const extras = <IdeaExtras p={p} />;

  return (
    <div className={s.ideaColumns}>
      <div className={s.mainColumn}>
        <IdeaHead p={p} ed={ed} d={d} editable={editable} />

        <div className={s.textCard}>
          <IdeaModeBar p={p} ed={ed} d={d} />

          {view === "idea" && p.page ? (
            <div className={s.ideaBody}>
              <IdeaSections ed={ed} who={p.page.who} depts={p.page.depts} whyOf={whyOf} after={extras} />
            </div>
          ) : view === "idea" ? (
            <IdeaText p={p} d={d} editable={editable} affects={affects} whyOf={whyOf} extras={extras} />
          ) : (
            <OverviewAi brief={brief} phone={phone} openScore={openScore} setOpenScore={setOpenScore} onOpenScore={p.onOpenScore} />
          )}
        </div>
      </div>
    </div>
  );
}
