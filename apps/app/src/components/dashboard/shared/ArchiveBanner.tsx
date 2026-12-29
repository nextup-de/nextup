"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useAct, useViewer, useWorkspace } from "@/components/workspace/contexts";
import { useLocale, useT } from "@/i18n/client";
import { NoBlock } from "@/components/cases/NoBlock";
import { SecondLook } from "@/components/cases/SecondLook";
import { useRelatedCase } from "@/components/cases/useRelatedCase";
import { noBlockOf } from "@/features/cases/raiser-view";
import type { ReducedCase } from "@/features/cases/reducer";
import { projectStatus } from "@/features/cases/mine/life-steps";
import type { ReducedProject } from "@/features/projects/types";
import { projectLabel, projectOfCase } from "@/features/projects/selectors";
import {
  beingSetUpLine, isHeldDraft, isOpenDraft, mayReadDraft, raiserDraftPanel, type RaiserDraftPanel as RaiserDraftPanelData,
} from "@/features/projects/views";
import { isPrivateIdea } from "@/features/cases/visibility";
import { useCaseNames } from "@/components/workspace/useCaseNames";
import { Fold } from "@/components/ui/elements";
import styles from "./CaseLoop.module.css";

type Decision = NonNullable<ReducedCase["decided"]>;

/**
 * What an archived idea says on its page: "Accepted on 14 Oct by T. Vogel → P-12 Shorter changeover · In progress", the no with its block, or,
 * for a merged case, where it went. `quiet`: under the raiser's own idea, whose box says the yes already (components/cases/RaiserStatus):
 * no second line for it, and the comment to the draft folded (DESIGN_RULES §9, Kevin 7 Dec 2026).
 */
export function ArchiveBanner({ c, quiet = false }: { c: ReducedCase; quiet?: boolean }) {
  const { S } = useWorkspace();
  if (c.merged !== null) return <MergedBanner merged={c.merged} />;
  // A no, also one a second look reopened (the case then has no live decision, but its no still tells what happened).
  const block = noBlockOf(c, S.day, S.rules.appealDays);
  if (block !== null) {
    return (
      <>
        <DeclinedBanner no={c.decided ?? c.decisions[c.decisions.length - 1]} />
        <NoBlock c={c} block={block} />
        <SecondLook c={c} />
      </>
    );
  }
  if (!c.archived || !c.decided) return null;
  return c.decided.answer === "yes" ? <AcceptedBanner c={c} yes={c.decided} quiet={quiet} /> : <Banner tone="no" />;
}

function Banner({ tone, children }: { tone: "yes" | "no"; children?: ReactNode }) {
  const t = useT();
  return (
    <div className={styles.banner} data-tone={tone} role="note" aria-label={t("dashboard.loopArchived")}>
      <span className={styles.bannerTag}>{t("dashboard.loopArchived")}</span>
      {children}
    </div>
  );
}

/** Today and yesterday read as words, older days as a date. */
function useDecidedWhen() {
  const { S, f } = useWorkspace();
  const t = useT();
  return (day: number) => (day === S.day || day === S.day - 1 ? f(day) : t("dashboard.loopWhenOn", { day: f(day) }));
}

function MergedBanner({ merged }: { merged: NonNullable<ReducedCase["merged"]> }) {
  const t = useT();
  const into = useRelatedCase().ofCase(merged.into);
  return (
    <div className={styles.banner} data-tone="no" role="note" aria-label={t("caseSee.statusMerged")} data-testid="merged-into">
      <span className={styles.bannerTag}>{t("caseSee.statusMerged")}</span>
      <span>{into.to
        ? <Link href={into.to} className={styles.bannerLink}>{t("caseSee.mergedInto", { title: into.title ?? "" })}</Link>
        : t("caseSee.mergedInto", { title: t("loopCase.aCase") })}{merged.note ? " — " + merged.note : ""}</span>
    </div>
  );
}

function DeclinedBanner({ no }: { no: Decision }) {
  const t = useT();
  const when = useDecidedWhen();
  return <Banner tone="no"><span data-testid="archived-no">{t("dashboard.loopDeclined", { when: when(no.day), by: no.by })}</span></Banner>;
}

/** The yes, and the project it became; for the raiser of a draft also the panel to comment on it. */
function AcceptedBanner({ c, yes, quiet }: { c: ReducedCase; yes: Decision; quiet: boolean }) {
  const { S } = useWorkspace();
  const { actorUserId } = useViewer();
  const act = useAct();
  const t = useT();
  const project = projectOfCase(S, c);
  const draft = project && isOpenDraft(project) ? project : undefined;
  const data = draft ? raiserDraftPanel(draft, actorUserId, c.fromUserId) : null;
  const panel = draft && data?.show ? <RaiserDraftPanel projectId={draft.id} panel={data} comment={act.project.comment} /> : null;
  if (quiet && c.fromUserId !== null && c.fromUserId === actorUserId) {
    return panel && <Fold summary={t("loopCase.draftPanel")} name="draft-raiser">{panel}</Fold>;
  }
  return (
    <>
      <Banner tone="yes"><AcceptedLine yes={yes} project={project} draft={draft} /></Banner>
      {panel}
    </>
  );
}

/** A draft the viewer may not read is "Accepted · being set up by {role}, start expected {date}" and no link; one they may read is
 *  "Draft → P-12 title" (SET). */
function AcceptedLine({ yes, project, draft }: { yes: Decision; project: ReducedProject | undefined; draft: ReducedProject | undefined }) {
  const { S, f, href, seed } = useWorkspace();
  const { role, actorUserId } = useViewer();
  const t = useT();
  const locale = useLocale();
  const names = useCaseNames();
  const when = useDecidedWhen();
  const hidden = project !== undefined && isHeldDraft(project)
    && !mayReadDraft(project, { role, userId: actorUserId }, S.cases.some((x) => project.sources.includes(x.id) && isPrivateIdea(x)));
  if (draft && hidden) {
    const line = beingSetUpLine(draft, seed.seats, names.roleTitle);
    return (
      <span data-testid="draft-being-set-up">
        {t("projectDraft.beingSetUp", { role: line.role || draft.lead, date: line.startDay === null ? t("loopCase.draftNoStart") : f(line.startDay) })}
      </span>
    );
  }
  return (
    <span>
      {draft ? t("projectDraft.title") : t("dashboard.loopAccepted", { when: when(yes.day), by: yes.by })}
      {project ? <>
        {!hidden && <>{" → "}<Link href={href("/projects/" + project.id)} className={styles.bannerLink}>{projectLabel(project)} {project.title}</Link></>}
        {" · "}{projectStatus(project.status, locale)}
      </> : null}
    </span>
  );
}

// The raiser of the case, not on the draft: what the lead wrote down of the goal, and one comment box.
type RaiserDraftPanelProps = { projectId: string; panel: RaiserDraftPanelData; comment: (projectId: string, text: string) => void };
function RaiserDraftPanel({ projectId, panel, comment }: RaiserDraftPanelProps) {
  const t = useT();
  const [text, setText] = useState("");
  const facts: [string, string | null][] = [
    [t("loopCase.draftGoal"), panel.goal], [t("loopCase.draftDoneWhen"), panel.doneWhen], [t("loopCase.draftBrief"), panel.brief],
  ];
  const rows = facts.filter(([, v]) => v);
  return (
    <section aria-label={t("loopCase.draftPanel")} data-testid="draft-raiser-panel">
      {rows.map(([k, v]) => <p key={k} className={styles.missing}><span className={styles.k}>{k}</span>{v}</p>)}
      {panel.canComment && (
        <form onSubmit={(e) => { e.preventDefault(); const v = text.trim(); if (!v) return; comment(projectId, v); setText(""); }}>
          <label htmlFor={"draft-comment-" + projectId} className={styles.k}>{t("loopCase.draftComment")}</label>
          <textarea id={"draft-comment-" + projectId} className={`${styles.field} ${styles.area}`} value={text} rows={3}
            onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="nh-btn nh-btn-secondary nh-btn-sm" disabled={!text.trim()}>{t("loopCase.draftSend")}</button>
        </form>
      )}
    </section>
  );
}
