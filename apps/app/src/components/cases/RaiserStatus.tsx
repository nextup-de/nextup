"use client";
// The raiser's box under the stage line (Paper "KEEP · Progress · sent back to you", "· not taken on", "· now a project"): the desk's question
// with Reply, or its no with the reason, what would make it a yes and Send it again (Kevin, 30 Nov 2026: a reject is not final), or the yes
// with the way to the project. The moves are the ones "Your move" had for the raiser; they live here now.
import Link from "next/link";
import { useState } from "react";
import { useAct, useShell, useViewer, useWorkspace } from "@/components/workspace/contexts";
import type { ReducedCase } from "@/features/cases/reducer";
import { EDIT_IDEA_EVENT, type RaiserBox } from "@/features/cases/raiser-box";
import { isPrivateIdea } from "@/features/cases/visibility";
import type { ReducedProject } from "@/features/projects/types";
import { isHeldDraft, mayReadDraft } from "@/features/projects/views";
import { useT } from "@/i18n/client";
import { avatarTone } from "@/lib/avatar";
import styles from "./RaiserStatus.module.css";
import { faceInitials } from "@/lib/utils/format";

/** What became of the yes, in the raiser's words: being set up, a project, or stopped (then with its own day). */
function projectWords(project: ReducedProject | undefined, by: string, t: ReturnType<typeof useT>): { head: string; line: string; day: number | null } {
  if (project?.stopped) {
    const { by: name, why, day } = project.stopped;
    return { head: t("inbox.raiserStopped"), line: t("inbox.raiserStoppedLine", { name, why }), day };
  }
  return project !== undefined && project.startedDay !== null
    ? { head: t("inbox.raiserProject"), line: t("inbox.raiserProjectLine", { name: by }), day: null }
    : { head: t("inbox.raiserSettingUp"), line: t("inbox.raiserSettingUpLine", { name: by }), day: null };
}

export function RaiserStatus({ c, box }: { c: ReducedCase; box: RaiserBox }) {
  const { f, href, S } = useWorkspace();
  const { role, actorUserId } = useViewer();
  const act = useAct();
  const { openSheet, showToast } = useShell();
  const t = useT();
  const [sent, setSent] = useState(false);
  // A yes opens a draft first (DESIGN_RULES §8.4): it is a project once it started, not before (Kevin, 7 Dec 2026).
  const project = box.kind === "project" ? S.projects.find((x) => x.id === box.projectId) : undefined;
  const became = projectWords(project, box.by, t);
  // The way to the project only where it opens: a draft the raiser is not on is "No such project" for them.
  const opens = project !== undefined && (!isHeldDraft(project) || mayReadDraft(project, { role, userId: actorUserId }, isPrivateIdea(c)));
  const head = box.kind === "back" ? t("inbox.raiserBack") : box.kind === "no" ? t("inbox.raiserNo") : became.head;
  return (
    <div className={styles.box} data-kind={box.kind} data-testid="raiser-status">
      <div className={styles.head}>
        <span className={styles.title}>{head}</span>
        <span className={styles.when}>{f(became.day ?? box.day)}</span>
      </div>
      {box.kind === "project" ? (
        <div className={styles.project}>
          <span className={styles.text}>{became.line}</span>
          {opens && <Link href={href("/projects/" + encodeURIComponent(box.projectId))} className="nh-btn nh-btn-primary" data-testid="raiser-open-project">{t("inbox.raiserOpenProject")} →</Link>}
        </div>
      ) : (
        <div className={styles.body}>
          <span className={styles.avatar} data-avatar={avatarTone(box.by)} aria-hidden="true">{faceInitials(box.by)}</span>
          <div className={styles.main}>
            <span className={styles.by}>{box.by}</span>
            <p className={styles.text}>{box.kind === "back" ? box.text : box.reason}</p>
            {box.kind === "no" && box.changeIf && <p className={styles.if}>{t("inbox.rejectedIf", { text: box.changeIf })}</p>}
            <div className={styles.moves}>
              {box.kind === "back"
                ? <>
                  <button type="button" className="nh-btn nh-btn-primary" onClick={() => window.dispatchEvent(new CustomEvent(EDIT_IDEA_EVENT, { detail: c.id }))} data-testid="raiser-edit">{t("inbox.raiserEdit")}</button>
                  <button type="button" className="nh-btn nh-btn-ghost" onClick={() => openSheet("reply", c.id)} data-testid="raiser-reply">{t("inbox.raiserReply")}</button>
                </>
                : !sent && <button type="button" className="nh-btn nh-btn-primary" onClick={() => { setSent(true); act.resend(c.id); showToast(t("inbox.resent")); }} data-testid="idea-resend">{t("inbox.resend")}</button>}
              <span className={styles.hint}>{box.kind === "back" ? t("inbox.raiserBackHint", { name: box.by }) : t("inbox.raiserNoHint")}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
