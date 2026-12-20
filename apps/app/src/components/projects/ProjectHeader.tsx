"use client";
import { useState } from "react";
import Link from "next/link";
import { useDemo } from "@/components/dashboard/DemoProvider";
import { PageHeader } from "@/components/ui/elements";
import type { ReducedProject } from "@/features/projects/types";
import type { JiraRow } from "@/features/projects/views";
import { useT } from "@/i18n/client";
import { DoneByLine } from "./move/DoneByLine";
import { NoLeadBanner } from "./move/NoLeadBanner";
import { PausePanel } from "./move/PausePanel";
import { useRights, useSend } from "./parts";
import { ProjectInfo } from "./ProjectInfo";
import { ProjectMenu, ProjectSheet, type HeadSheet } from "./head/ProjectMenu";
import head from "./head/Head.module.css";
import styles from "./Projects.module.css";

/** The head says what the project is: the title and, right of it, Start (while planned, in the tab view; project pages hold it in the Overview's move card), Manage
 *  (move the date, pause, done, stop) and an (i) that opens the details on request (status, where it came from, who
 *  leads it, the tools). Under the title: the done-by date, the states that need a move, and the sheet Manage opened.
 *  On a laptop or monitor the sidebar is the way back; a phone keeps the back link. */
export function ProjectHeader({ p, jira, start = false }: { p: ReducedProject; jira: JiraRow; start?: boolean }) {
  const { href } = useDemo();
  const t = useT();
  const [sheet, setSheet] = useState<HeadSheet | null>(null);
  return (
    <div className={styles.hero}>
      <Link href={href("/projects")} className={styles.back}>{t("projects.backToAll")}</Link>
      <PageHeader
        title={p.title}
        action={<div className={head.tools}>{start && <StartButton p={p} />}<ProjectMenu p={p} onPick={setSheet} /><ProjectInfo p={p} jira={jira} /></div>}
      />
      {/* A project that keeps moving (plan MOV): the done-by date, a pause, and No lead when the lead left. */}
      <DoneByLine p={p} />
      <PausePanel p={p} />
      <NoLeadBanner p={p} />
      {sheet && <ProjectSheet key={sheet} p={p} sheet={sheet} onClose={() => setSheet(null)} />}
    </div>
  );
}

// Start, while planned: the lead's one move, next to the title. Done and stop (plan RES) are in the Manage menu.
function StartButton({ p }: { p: ReducedProject }) {
  const { act } = useDemo();
  const r = useRights(p);
  const send = useSend(p);
  const t = useT();
  if (p.status !== "planning" || !r.lead) return null;
  // Without a baseline the button waits; the move above the stepper says what to do, the tooltip says why.
  return (
    <button type="button" className="nh-btn nh-btn-primary nh-btn-sm" disabled={!p.baseline} title={p.baseline ? undefined : t("projects.permStartNeedsBaseline")} onClick={() => send("project.started", {}, () => act.project.start(p.id))}>
      {t("projects.move_start")}
    </button>
  );
}
