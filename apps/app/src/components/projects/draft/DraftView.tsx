"use client";
// A project draft as a page: what a yes opened, before it starts. Design: Paper "Project draft ·
// setup"; set up as a process (Kevin, 13 Nov 2026): the status lines on top (lead, template, team, goal, baseline, start)
// and under them one step at a time. It opens on the first open step; Next moves on (the main button once the step is
// done), Back goes back when one needs a second look, and a line shows its step. Every control is one act.project.* event,
// shown only when the server's rules would let it through (features/projects/draft).
import Link from "next/link";
import { useEffect, useState } from "react";
import { useViewer, useWorkspace } from "@/components/workspace/contexts";
import { PageHeader } from "@/components/ui/elements";
import { draftView } from "@/features/projects/draft";
import type { ReducedProject } from "@/features/projects/types";
import { useT } from "@/i18n/client";
import { clearSetupIntent, hasSetupIntent } from "@/lib/setup-intent";
import { BaselinePanel } from "../ProjectMeasure";
import { actorOf } from "@/components/workspace/viewer";
import { useRights } from "../parts";
import approvalStyles from "./ApprovalSteps.module.css";
import styles from "./Draft.module.css";
import { DraftGoal } from "./DraftGoal";
import { DraftHints } from "./DraftHints";
import { InvitePanel } from "./DraftInvites";
import { DraftLate } from "./DraftLate";
import { DraftLead } from "./DraftLead";
import { DraftProgress, STEPS } from "./DraftProgress";
import { DraftStart } from "./DraftStart";
import { DraftTemplate } from "./DraftTemplate";
import { SetupDialog } from "./SetupDialog";
import { useDraftApprovals } from "./useDraftApprovals";
import { useDraftStep } from "./useDraftStep";
import { useProjectHints } from "./useProjectHints";

/** The Set up window and the button that opens it, for whoever may set it up. */
function DraftSetup({ p }: { p: ReducedProject }) {
  const t = useT();
  const r = useRights(p);
  // From the Inbox's Set up project (?setup=1): the window is open on arrival. On a client move the first render may still see the
  // old address, so this tab's own Set up project counts too (lib/setup-intent).
  const asked = () => new URLSearchParams(window.location.search).get("setup") === "1" || hasSetupIntent(p.id);
  const [open, setOpen] = useState(() => typeof window !== "undefined" && asked());
  useEffect(() => { if (open) clearSetupIntent(); }, [open]);
  const mayInvite = r.check("project.invited", { userId: "-", role: "member" }).ok;
  if (!mayInvite && !r.check("project.page.added", { pageId: "probe", title: "-", icon: "doc", tools: [] }).ok) return null;
  return (
    <>
      <button type="button" className={`nh-btn nh-btn-ghost nh-btn-sm ${styles.setupBtn}`} onClick={() => setOpen(true)}>
        {t("projectDraft.setupTitle")}
      </button>
      {open && <SetupDialog p={p} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Back and Next. Next is quiet while a needed step is open (its own button is the main one), the main button once it is done; an open optional
 *  step is skipped. */
function DraftFoot({ step, pick, done, optional }: ReturnType<typeof useDraftStep>) {
  const t = useT();
  const at = STEPS.indexOf(step);
  return (
    <div className={styles.stepFoot}>
      {at > 0 && (
        <button type="button" className={styles.quiet} onClick={() => pick(STEPS[at - 1])}><span aria-hidden="true">← </span>{t("common.back")}</button>
      )}
      <span className={styles.stepGap} />
      {at < STEPS.length - 1 && (
        <button type="button" className={`nh-btn ${done || optional ? "nh-btn-primary" : "nh-btn-ghost"} nh-btn-sm`} onClick={() => pick(STEPS[at + 1])}>
          {optional && !done ? t("projectDraft.skip") : t("common.next")}<span aria-hidden="true"> →</span>
        </button>
      )}
    </div>
  );
}

export function DraftView({ p }: { p: ReducedProject }) {
  const viewer = useViewer();
  const { S, href } = useWorkspace();
  const t = useT();
  const r = useRights(p);
  const view = draftView(p, actorOf(viewer), S);
  const { stepHints, baseHint } = useProjectHints(p);
  const approvals = useDraftApprovals(p, r.lead);
  const at = useDraftStep(view);
  const { step, pick, toNextOpen } = at;

  return (
    <div className={styles.page} data-testid="project-draft">
      <Link href={href("/projects")} className={styles.back}>{t("projects.backToAll")}</Link>
      {/* The title and the stepper: who leads it and when it starts are said once, by the stepper's lines (DESIGN_RULES §9). */}
      <PageHeader title={p.title} />
      <DraftSetup p={p} />
      {approvals.waits && <span className={approvalStyles.badge} data-testid="draft-waits-approval">{t("approvals.waitsForApproval")}</span>}

      {view.late && view.may.moveStart && view.startDay !== null && <DraftLate p={p} startDay={view.startDay} />}
      <DraftProgress p={p} view={view} at={step} onPick={pick} />

      <div className={styles.stepBox} data-testid="draft-step" data-step={step}>
        {/* A lead who took it has nothing left to do here: the stepper's line names them. */}
        {step === "lead" && p.leadState === "pending" && <DraftLead p={p} view={view} />}
        {step === "template" && <DraftTemplate p={p} view={view} />}
        {step === "template" && stepHints.length > 0 && r.addStep && <DraftHints p={p} hints={stepHints} />}
        {step === "team" && <InvitePanel p={p} bare />}
        {/* "Save the goal" saves and moves on. The baseline stays after its save: it shows the number and, where a second person
            confirms it, who; Next is then the main button. */}
        {step === "goal" && <DraftGoal p={p} view={view} onSaved={() => toNextOpen("goal")} />}
        {step === "baseline" && <div className={styles.card}><BaselinePanel p={p} hint={baseHint} /></div>}
        {step === "start" && <DraftStart p={p} view={view} lead={r.lead} approvals={approvals} pick={pick} />}
      </div>

      <DraftFoot {...at} />
    </div>
  );
}
